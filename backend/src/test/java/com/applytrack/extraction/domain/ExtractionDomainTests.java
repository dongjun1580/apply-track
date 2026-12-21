package com.applytrack.extraction.domain;

import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ExtractionDomainTests {
    @Test
    void fingerprintUsesLengthPrefixedVersionAndRetryOf() {
        UUID version = UUID.fromString("11111111-1111-1111-1111-111111111111");
        UUID retry = UUID.fromString("22222222-2222-2222-2222-222222222222");
        String first = ExtractionFingerprints.creation(version, null);
        String same = ExtractionFingerprints.creation(version, null);
        String otherRetry = ExtractionFingerprints.creation(version, retry);
        String otherVersion = ExtractionFingerprints.creation(retry, null);

        assertThat(first).isEqualTo(same).matches("^[0-9a-f]{64}$");
        assertThat(first).isNotEqualTo(otherRetry);
        assertThat(first).isNotEqualTo(otherVersion);
    }

    @Test
    void previewChunksKeepUtf16LimitAndSurrogatePairsTogether() {
        String pair = "\uD83D\uDE00";
        String text = "a".repeat(1999) + pair + "b".repeat(10);
        List<String> chunks = PreviewChunks.split(text);

        assertThat(chunks.getFirst()).hasSize(1999);
        assertThat(chunks.get(1)).startsWith(pair);
        assertThat(String.join("", chunks)).isEqualTo(text);
        assertThat(chunks).allSatisfy(chunk -> assertThat(chunk.length()).isLessThanOrEqualTo(2000));
        assertThat(PreviewChunks.split("가".repeat(2000))).containsExactly("가".repeat(2000));
    }

    @Test
    void successWarningsStayFixedAndUnknownFailureCodesBecomeInternal() {
        assertThat(ExtractionWarnings.SUCCESS)
                .containsExactly("LAYOUT_UNVERIFIED", "OCR_NOT_PERFORMED");
        assertThat(ExtractionFailureCodes.safe("PARSE_FAILED")).isEqualTo("PARSE_FAILED");
        assertThat(ExtractionFailureCodes.safe("SOURCE_UNAVAILABLE")).isEqualTo("SOURCE_UNAVAILABLE");
        assertThat(ExtractionFailureCodes.safe("secret-path")).isEqualTo("INTERNAL_ERROR");
        assertThat(ExtractionFailureCodes.parser("TIMEOUT")).isTrue();
        assertThat(ExtractionFailureCodes.parser("FILE_UNAVAILABLE")).isFalse();
        assertThat(ExtractionWarnings.CAPTURE_SUCCESS)
                .containsExactly("OCR_UNVERIFIED", "LAYOUT_UNVERIFIED");
    }

    @Test
    void captureFingerprintAndOcrBoundsStayIndependentFromDocumentKeys() {
        UUID capture = UUID.fromString("11111111-1111-1111-1111-111111111111");
        UUID retry = UUID.fromString("22222222-2222-2222-2222-222222222222");
        String first = ExtractionFingerprints.captureCreation(capture, null);
        assertThat(first).isEqualTo(ExtractionFingerprints.captureCreation(capture, null)).matches("^[0-9a-f]{64}$");
        assertThat(first).isNotEqualTo(ExtractionFingerprints.captureCreation(capture, retry));
        assertThat(first).isNotEqualTo(ExtractionFingerprints.creation(capture, null));
        assertThat(CaptureOcrLimits.exceedsOcrBounds(6000, 2000)).isFalse();
        assertThat(CaptureOcrLimits.exceedsOcrBounds(6001, 10)).isTrue();
        assertThat(CaptureOcrLimits.exceedsOcrBounds(4000, 3001)).isTrue();
    }
}
