package com.applytrack.progress.adapter;

import com.applytrack.progress.adapter.web.StagePageQueryParser;
import com.applytrack.progress.adapter.web.StageRevisionQueryParser;
import com.applytrack.progress.application.ProgressFailure;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class StageQueryParserTests {
    @Test
    void omittedPageQueryUsesDefaultsAndAcceptsAsciiBounds() {
        var omitted = StagePageQueryParser.parse(new MockHttpServletRequest());
        assertThat(omitted.page()).isZero();
        assertThat(omitted.size()).isEqualTo(20);

        var request = new MockHttpServletRequest();
        request.addParameter("page", "2147483647");
        request.addParameter("size", "100");
        var query = StagePageQueryParser.parse(request);
        assertThat(query.page()).isEqualTo(Integer.MAX_VALUE);
        assertThat(query.size()).isEqualTo(100);
    }

    @Test
    void rejectsDuplicateBlankUnknownAndNonAsciiPageValues() {
        assertInvalidPage(request -> request.addParameter("sort", "NEWEST"));
        assertInvalidPage(request -> request.addParameter("page", ""));
        assertInvalidPage(request -> request.addParameter("size", " "));
        assertInvalidPage(request -> request.addParameter("page", "-1"));
        assertInvalidPage(request -> request.addParameter("page", "+1"));
        assertInvalidPage(request -> request.addParameter("page", "1.0"));
        assertInvalidPage(request -> request.addParameter("page", " 1"));
        assertInvalidPage(request -> request.addParameter("page", "2147483648"));
        assertInvalidPage(request -> request.addParameter("size", "0"));
        assertInvalidPage(request -> request.addParameter("size", "101"));
        assertInvalidPage(request -> {
            request.addParameter("page", "0");
            request.addParameter("page", "1");
        });
    }

    @Test
    void revisionQueryRequiresSingleAsciiRevision() {
        var request = new MockHttpServletRequest();
        request.addParameter("revision", "0");
        assertThat(StageRevisionQueryParser.parse(request)).isZero();

        var max = new MockHttpServletRequest();
        max.addParameter("revision", Long.toString(Long.MAX_VALUE));
        assertThat(StageRevisionQueryParser.parse(max)).isEqualTo(Long.MAX_VALUE);

        assertInvalidRevision(query -> {
        });
        assertInvalidRevision(query -> query.addParameter("revision", "-1"));
        assertInvalidRevision(query -> query.addParameter("revision", "1.0"));
        assertInvalidRevision(query -> {
            query.addParameter("revision", "0");
            query.addParameter("revision", "1");
        });
        assertInvalidRevision(query -> {
            query.addParameter("revision", "0");
            query.addParameter("_csrf", "token");
        });
    }

    private static void assertInvalidPage(java.util.function.Consumer<MockHttpServletRequest> customize) {
        var request = new MockHttpServletRequest();
        customize.accept(request);
        assertThatThrownBy(() -> StagePageQueryParser.parse(request))
                .isInstanceOf(ProgressFailure.InvalidStage.class);
    }

    private static void assertInvalidRevision(java.util.function.Consumer<MockHttpServletRequest> customize) {
        var request = new MockHttpServletRequest();
        customize.accept(request);
        assertThatThrownBy(() -> StageRevisionQueryParser.parse(request))
                .isInstanceOf(ProgressFailure.InvalidStage.class);
    }
}
