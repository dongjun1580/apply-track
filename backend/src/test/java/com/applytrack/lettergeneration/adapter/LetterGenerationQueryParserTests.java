package com.applytrack.lettergeneration.adapter;

import com.applytrack.lettergeneration.adapter.web.LetterGenerationQueryParser;
import com.applytrack.lettergeneration.application.LetterGenerationFailure;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LetterGenerationQueryParserTests {
    @Test
    void omittedQueriesUseDefaultsAndAcceptAsciiBounds() {
        var omitted = LetterGenerationQueryParser.parseList(new MockHttpServletRequest());
        assertThat(omitted.page()).isZero();
        assertThat(omitted.size()).isEqualTo(20);

        var request = new MockHttpServletRequest();
        request.addParameter("page", "0");
        request.addParameter("size", "100");
        var query = LetterGenerationQueryParser.parseList(request);
        assertThat(query.page()).isZero();
        assertThat(query.size()).isEqualTo(100);
    }

    @Test
    void rejectsDuplicateBlankUnknownAndNonAsciiPageValues() {
        assertInvalid(request -> request.addParameter("sort", "NEWEST"));
        assertInvalid(request -> request.addParameter("page", ""));
        assertInvalid(request -> request.addParameter("size", " "));
        assertInvalid(request -> request.addParameter("page", "-1"));
        assertInvalid(request -> request.addParameter("page", "+1"));
        assertInvalid(request -> request.addParameter("size", "0"));
        assertInvalid(request -> request.addParameter("size", "101"));
        assertInvalid(request -> {
            request.addParameter("page", "1");
            request.addParameter("page", "2");
        });
        MockHttpServletRequest detail = new MockHttpServletRequest();
        detail.addParameter("page", "0");
        detail.setQueryString("page=0");
        assertThatThrownBy(() -> LetterGenerationQueryParser.requireNoQuery(detail))
                .isInstanceOf(LetterGenerationFailure.Invalid.class);
        MockHttpServletRequest csrfOnly = new MockHttpServletRequest();
        csrfOnly.addParameter("_csrf", "synthetic-test-token");
        LetterGenerationQueryParser.requireNoQuery(csrfOnly);
    }

    private static void assertInvalid(java.util.function.Consumer<MockHttpServletRequest> mutate) {
        MockHttpServletRequest request = new MockHttpServletRequest();
        mutate.accept(request);
        assertThatThrownBy(() -> LetterGenerationQueryParser.parseList(request))
                .isInstanceOf(LetterGenerationFailure.Invalid.class);
    }
}
