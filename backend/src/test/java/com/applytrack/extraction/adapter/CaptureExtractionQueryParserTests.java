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

    @Test
    void historyDefaultsToTwentyAndRejectsUnknownEmptyDuplicateAndNonAscii() {
        var omitted = CaptureExtractionQueryParser.parseHistory(new MockHttpServletRequest());
        assertThat(omitted.page()).isZero();
        assertThat(omitted.size()).isEqualTo(20);

        var accepted = new MockHttpServletRequest();
        accepted.addParameter("page", "2147483647");
        accepted.addParameter("size", "100");
        var parsed = CaptureExtractionQueryParser.parseHistory(accepted);
        assertThat(parsed.page()).isEqualTo(Integer.MAX_VALUE);
        assertThat(parsed.size()).isEqualTo(100);

        var duplicate = new MockHttpServletRequest();
        duplicate.addParameter("page", "0");
        duplicate.addParameter("page", "1");
        var empty = new MockHttpServletRequest();
        empty.addParameter("size", "");
        var unknown = new MockHttpServletRequest();
        unknown.addParameter("captureId", captureId().toString());
        var overflow = new MockHttpServletRequest();
        overflow.addParameter("page", "2147483648");
        var tooWide = new MockHttpServletRequest();
        tooWide.addParameter("size", "101");
        var nonAscii = new MockHttpServletRequest();
        nonAscii.addParameter("page", "１");
        assertThatThrownBy(() -> CaptureExtractionQueryParser.parseHistory(duplicate))
                .isInstanceOf(ExtractionFailure.Invalid.class);
        assertThatThrownBy(() -> CaptureExtractionQueryParser.parseHistory(empty))
                .isInstanceOf(ExtractionFailure.Invalid.class);
        assertThatThrownBy(() -> CaptureExtractionQueryParser.parseHistory(unknown))
                .isInstanceOf(ExtractionFailure.Invalid.class);
        assertThatThrownBy(() -> CaptureExtractionQueryParser.parseHistory(overflow))
                .isInstanceOf(ExtractionFailure.Invalid.class);
        assertThatThrownBy(() -> CaptureExtractionQueryParser.parseHistory(tooWide))
                .isInstanceOf(ExtractionFailure.Invalid.class);
        assertThatThrownBy(() -> CaptureExtractionQueryParser.parseHistory(nonAscii))
                .isInstanceOf(ExtractionFailure.Invalid.class);
    }

    private static UUID captureId() {
        return UUID.fromString("11111111-1111-1111-1111-111111111111");
    }
}
