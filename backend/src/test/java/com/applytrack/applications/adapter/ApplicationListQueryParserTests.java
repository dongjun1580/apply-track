package com.applytrack.applications.adapter;

import com.applytrack.applications.adapter.web.ApplicationListQueryParser;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

class ApplicationListQueryParserTests {
    @Test
    void omittedQueryUsesApiDefaults() {
        var query = ApplicationListQueryParser.parse(new MockHttpServletRequest());
        assertThat(query.page()).isZero();
        assertThat(query.size()).isEqualTo(20);
        assertThat(query.submissionStatus()).isEqualTo("ALL");
        assertThat(query.sort()).isEqualTo("NEWEST");
        assertThat(query.deadline()).isEqualTo("ALL");
        assertThat(query.q()).isNull();
    }

    @Test
    void acceptsOneTrimmedTermOfAtMostOneHundredCodePoints() {
        var request = new MockHttpServletRequest();
        String limit = "한 글".repeat(33) + "🚀";
        request.addParameter("q", "\u00a0 " + limit + "\ufeff");
        assertThat(ApplicationListQueryParser.parse(request).q()).isEqualTo(limit);
        assertInvalid(r -> r.addParameter("q", "a", "a"));
        for (String invalid : new String[]{"", " \u00a0", "line\n", "\tvalue", "a\u007fb", limit + "a"}) {
            assertInvalid(r -> r.addParameter("q", invalid));
        }
    }

    @Test
    void acceptsAsciiPageAndSizeBounds() {
        var request = new MockHttpServletRequest();
        request.addParameter("page", "2147483647");
        request.addParameter("size", "100");
        request.addParameter("submissionStatus", "PREPARING");
        request.addParameter("sort", "DEADLINE");
        request.addParameter("deadline", "SOON");
        var query = ApplicationListQueryParser.parse(request);
        assertThat(query.page()).isEqualTo(Integer.MAX_VALUE);
        assertThat(query.size()).isEqualTo(100);
        assertThat(query.submissionStatus()).isEqualTo("PREPARING");
        assertThat(query.sort()).isEqualTo("DEADLINE");
        assertThat(query.deadline()).isEqualTo("SOON");
    }

    @Test
    void rejectsDuplicateBlankUnknownAndNonAsciiPageValues() {
        assertInvalid(request -> request.addParameter("sort", "NEWEST", "DEADLINE"));
        assertInvalid(request -> request.addParameter("deadline", ""));
        assertInvalid(request -> request.addParameter("submissionStatus", " "));
        assertInvalid(request -> request.addParameter("ownerId", UUID_TEXT));
        assertInvalid(request -> request.addParameter("page", "-1"));
        assertInvalid(request -> request.addParameter("page", "+1"));
        assertInvalid(request -> request.addParameter("page", "1.0"));
        assertInvalid(request -> request.addParameter("page", " 1"));
        assertInvalid(request -> request.addParameter("page", "2147483648"));
        assertInvalid(request -> request.addParameter("size", "0"));
        assertInvalid(request -> request.addParameter("size", "101"));
        assertInvalid(request -> request.addParameter("sort", "newest"));
        assertInvalid(request -> request.addParameter("deadline", "TOMORROW"));
        assertInvalid(request -> {
            request.addParameter("page", "0");
            request.addParameter("page", "1");
        });
    }

    private static final String UUID_TEXT = "00000000-0000-0000-0000-000000000001";

    private static void assertInvalid(java.util.function.Consumer<MockHttpServletRequest> customize) {
        var request = new MockHttpServletRequest();
        customize.accept(request);
        assertThatIllegalArgumentException().isThrownBy(() -> ApplicationListQueryParser.parse(request));
    }
}
