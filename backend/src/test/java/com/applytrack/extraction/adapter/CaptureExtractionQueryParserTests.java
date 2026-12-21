package com.applytrack.extraction.adapter;

import com.applytrack.extraction.adapter.web.CaptureExtractionQueryParser;
import com.applytrack.extraction.application.ExtractionFailure;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CaptureExtractionQueryParserTests {
    @Test
    void listRequiresCaptureIdAndPreviewRejectsUnknownQuery() {
        UUID captureId = UUID.fromString("11111111-1111-1111-1111-111111111111");
        var list = new MockHttpServletRequest();
        list.addParameter("captureId", captureId.toString());
        var parsed = CaptureExtractionQueryParser.parseList(list);
        assertThat(parsed.captureId()).isEqualTo(captureId);
        assertThat(parsed.page()).isZero();
        assertThat(parsed.size()).isEqualTo(20);

        var shortened = new MockHttpServletRequest();
        shortened.addParameter("captureId", "1-1-1-1-1");
        assertThatThrownBy(() -> CaptureExtractionQueryParser.parseList(shortened))
                .isInstanceOf(ExtractionFailure.Invalid.class);

        var missing = new MockHttpServletRequest();
        missing.addParameter("page", "0");
        assertThatThrownBy(() -> CaptureExtractionQueryParser.parseList(missing))
                .isInstanceOf(ExtractionFailure.Invalid.class);

        var preview = new MockHttpServletRequest();
        preview.addParameter("captureId", captureId.toString());
        assertThatThrownBy(() -> CaptureExtractionQueryParser.parsePreview(preview))
                .isInstanceOf(ExtractionFailure.Invalid.class);
    }
}
