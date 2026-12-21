package com.applytrack.extraction.adapter;

import com.applytrack.extraction.adapter.web.ExtractionQueryParser;
import com.applytrack.extraction.application.ExtractionFailure;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class ExtractionQueryParserTests {
    @Test
    void omittedQueriesUseDefaultsAndAcceptAsciiBounds() {
        var omitted = ExtractionQueryParser.parseList(new MockHttpServletRequest());
        assertThat(omitted.page()).isZero();
        assertThat(omitted.size()).isEqualTo(20);

        var request = new MockHttpServletRequest();
        request.addParameter("page", "2147483647");
        request.addParameter("size", "100");
        var query = ExtractionQueryParser.parseList(request);
        assertThat(query.page()).isEqualTo(Integer.MAX_VALUE);
        assertThat(query.size()).isEqualTo(100);

        var preview = new MockHttpServletRequest();
        preview.addParameter("size", "50");
        assertThat(ExtractionQueryParser.parsePreview(preview).size()).isEqualTo(50);
    }

    @Test
    void rejectsDuplicateBlankUnknownAndNonAsciiPageValues() {
        assertInvalid(request -> request.addParameter("sort", "NEWEST"), true);
        assertInvalid(request -> request.addParameter("page", ""), true);
        assertInvalid(request -> request.addParameter("size", " "), true);
        assertInvalid(request -> request.addParameter("page", "-1"), true);
        assertInvalid(request -> request.addParameter("page", "+1"), true);
        assertInvalid(request -> request.addParameter("page", "1.0"), true);
        assertInvalid(request -> request.addParameter("page", " 1"), true);
        assertInvalid(request -> request.addParameter("page", "2147483648"), true);
        assertInvalid(request -> request.addParameter("size", "0"), true);
        assertInvalid(request -> request.addParameter("size", "101"), true);
        assertInvalid(request -> {
            request.addParameter("page", "0");
            request.addParameter("page", "1");
        }, true);
        assertInvalid(request -> request.addParameter("size", "51"), false);
        assertInvalid(MockHttpServletRequest::new, false);
    }

    private static void assertInvalid(java.util.function.Consumer<MockHttpServletRequest> customize, boolean list) {
        var request = new MockHttpServletRequest();
        customize.accept(request);
        if (!list && request.getParameterMap().isEmpty()) {
            request.addParameter("extra", "1");
        }
        assertThatThrownBy(() -> {
            if (list) {
                ExtractionQueryParser.parseList(request);
            } else {
                ExtractionQueryParser.parsePreview(request);
            }
        }).isInstanceOf(ExtractionFailure.Invalid.class);
    }
}
