package com.applytrack.preparation.domain;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;

class PreparationDomainTests {
    @Test
    void promptLimitAndCaptureMediaRejectUnsupportedValues() {
        assertThat(QuestionPrompt.normalize("  지원 동기  ")).isEqualTo("지원 동기");
        assertThatThrownBy(() -> QuestionPrompt.normalize("   ")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> QuestionPrompt.normalize("a".repeat(5001))).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> QuestionPrompt.normalize("문항\u0000내용")).isInstanceOf(IllegalArgumentException.class);
        assertThat(QuestionPrompt.normalize("문항\n내용\t확인")).contains("\n", "\t");

        assertThat(QuestionLimit.of(null, "UNKNOWN").unit()).isEqualTo(LimitUnit.UNKNOWN);
        assertThat(QuestionLimit.of(100, "CHARACTERS").value()).isEqualTo(100);
        assertThatThrownBy(() -> QuestionLimit.of(null, "CHARACTERS")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> QuestionLimit.of(10, "UNKNOWN")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> QuestionLimit.of(0, "BYTES")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> LimitUnit.parse("characters")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> SpacePolicy.parse("included")).isInstanceOf(IllegalArgumentException.class);

        CaptureImageMedia.requireAccepted(CaptureImageMedia.PNG);
        CaptureImageMedia.requireAccepted(CaptureImageMedia.JPEG);
        assertThatThrownBy(() -> CaptureImageMedia.requireAccepted("application/pdf"))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
