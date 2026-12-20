package com.applytrack.letters.domain;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LetterAnswerTextTests {
    @Test
    void keepsWhitespaceAndNormalizesLineEndingsWithoutTrimming() {
        assertThat(LetterAnswerText.normalize("  앞뒤 공백\r\n다음\r줄\t유지  "))
                .isEqualTo("  앞뒤 공백\n다음\n줄\t유지  ");
        assertThat(LetterAnswerText.normalize("")).isEmpty();
    }

    @Test
    void rejectsMissingTextControlsAndOverlongUtf16() {
        assertThatThrownBy(() -> LetterAnswerText.normalize(null))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> LetterAnswerText.normalize("본문\u0000"))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> LetterAnswerText.normalize("a".repeat(20_001)))
                .isInstanceOf(IllegalArgumentException.class);
        assertThat(LetterAnswerText.normalize("😀".repeat(10_000))).hasSize(20_000);
        assertThatThrownBy(() -> LetterAnswerText.normalize("😀".repeat(10_001)))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
