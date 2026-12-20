package com.applytrack.applications.adapter;

import com.applytrack.applications.adapter.web.ApplicationRevisionQueryParser;
import com.applytrack.applications.adapter.web.ApplicationTrashQueryParser;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

class ApplicationTrashQueryParserTests {
    @Test
    void omittedTrashQueryUsesDefaults() {
        var query = ApplicationTrashQueryParser.parse(new MockHttpServletRequest());
        assertThat(query.page()).isZero();
        assertThat(query.size()).isEqualTo(20);
    }

    @Test
    void acceptsAsciiPageAndSizeBounds() {
        var request = new MockHttpServletRequest();
        request.addParameter("page", "2147483647");
        request.addParameter("size", "100");
        var query = ApplicationTrashQueryParser.parse(request);
        assertThat(query.page()).isEqualTo(Integer.MAX_VALUE);
        assertThat(query.size()).isEqualTo(100);
    }

    @Test
    void rejectsUnknownDuplicateBlankAndListSortKeys() {
        assertInvalidTrash(request -> request.addParameter("sort", "NEWEST"));
        assertInvalidTrash(request -> request.addParameter("deadline", "ALL"));
        assertInvalidTrash(request -> request.addParameter("submissionStatus", "PREPARING"));
        assertInvalidTrash(request -> request.addParameter("page", ""));
        assertInvalidTrash(request -> request.addParameter("page", "-1"));
        assertInvalidTrash(request -> request.addParameter("page", "+1"));
        assertInvalidTrash(request -> request.addParameter("size", "0"));
        assertInvalidTrash(request -> request.addParameter("size", "101"));
        assertInvalidTrash(request -> {
            request.addParameter("page", "0");
            request.addParameter("page", "1");
        });
    }

    @Test
    void deleteRevisionRequiresExactAsciiKey() {
        var request = new MockHttpServletRequest();
        request.addParameter("revision", "0");
        assertThat(ApplicationRevisionQueryParser.parse(request)).isZero();
        var max = new MockHttpServletRequest();
        max.addParameter("revision", Long.toString(Long.MAX_VALUE));
        assertThat(ApplicationRevisionQueryParser.parse(max)).isEqualTo(Long.MAX_VALUE);
        assertInvalidRevision(query -> {
        });
        assertInvalidRevision(query -> query.addParameter("revision", "-1"));
        assertInvalidRevision(query -> query.addParameter("revision", "+1"));
        assertInvalidRevision(query -> query.addParameter("revision", "1.0"));
        assertInvalidRevision(query -> query.addParameter("revision", "9223372036854775808"));
        assertInvalidRevision(query -> {
            query.addParameter("revision", "0");
            query.addParameter("revision", "1");
        });
        assertInvalidRevision(query -> {
            query.addParameter("revision", "0");
            query.addParameter("page", "0");
        });
    }

    private static void assertInvalidTrash(java.util.function.Consumer<MockHttpServletRequest> customize) {
        var request = new MockHttpServletRequest();
        customize.accept(request);
        assertThatIllegalArgumentException().isThrownBy(() -> ApplicationTrashQueryParser.parse(request));
    }

    private static void assertInvalidRevision(java.util.function.Consumer<MockHttpServletRequest> customize) {
        var request = new MockHttpServletRequest();
        customize.accept(request);
        assertThatIllegalArgumentException().isThrownBy(() -> ApplicationRevisionQueryParser.parse(request));
    }
}
