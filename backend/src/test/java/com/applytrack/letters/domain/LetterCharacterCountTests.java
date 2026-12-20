package com.applytrack.letters.domain;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class LetterCharacterCountTests {
    @Test
    void countsUnicodeCodePointsAndExactWhiteSpaceSet() {
        assertThat(LetterCharacterCount.codePoints("가가")).isEqualTo(2);
        assertThat(LetterCharacterCount.utf8Bytes("가가")).isEqualTo(6);
        assertThat(LetterCharacterCount.codePoints("😀가")).isEqualTo(2);
        assertThat(LetterCharacterCount.utf8Bytes("😀가")).isEqualTo(7);

        int[] whiteSpace = {
                0x0009, 0x000A, 0x000B, 0x000C, 0x000D, 0x0020, 0x0085, 0x00A0, 0x1680,
                0x2000, 0x2001, 0x2002, 0x2003, 0x2004, 0x2005, 0x2006, 0x2007, 0x2008, 0x2009, 0x200A,
                0x2028, 0x2029, 0x202F, 0x205F, 0x3000
        };
        for (int codePoint : whiteSpace) {
            assertThat(LetterCharacterCount.isUnicodeWhiteSpace(codePoint)).isTrue();
            assertThat(LetterCharacterCount.isBlank(Character.toString(codePoint))).isTrue();
        }
        assertThat(LetterCharacterCount.isUnicodeWhiteSpace(0x200B)).isFalse();
        assertThat(LetterCharacterCount.isUnicodeWhiteSpace(0x180E)).isFalse();
        assertThat(LetterCharacterCount.isUnicodeWhiteSpace(0xFEFF)).isFalse();
        assertThat(LetterCharacterCount.isBlank("\u00A0\u3000\n\t")).isTrue();
        assertThat(LetterCharacterCount.isBlank(" 가 ")).isFalse();
        assertThat(LetterCharacterCount.withoutWhiteSpace("가\u00A0나\u3000")).isEqualTo(2);
        assertThat(LetterCharacterCount.codePoints("가\u00A0나\u3000")).isEqualTo(4);
    }

    @Test
    void enforcesKnownCharacterLimitsAndIgnoresBytesOrUnknown() {
        assertThat(LetterCharacterCount.exceedsKnownCharacterLimit("가가", 2, "CHARACTERS", "INCLUDED")).isFalse();
        assertThat(LetterCharacterCount.exceedsKnownCharacterLimit("가가가", 2, "CHARACTERS", "INCLUDED")).isTrue();
        assertThat(LetterCharacterCount.exceedsKnownCharacterLimit("가 가", 2, "CHARACTERS", "EXCLUDED")).isFalse();
        assertThat(LetterCharacterCount.exceedsKnownCharacterLimit("가 가", 2, "CHARACTERS", "INCLUDED")).isTrue();
        assertThat(LetterCharacterCount.exceedsKnownCharacterLimit("가", 2, "BYTES", "INCLUDED")).isFalse();
        assertThat(LetterCharacterCount.exceedsKnownCharacterLimit("가가가", 1, "CHARACTERS", "UNKNOWN")).isFalse();
        assertThat(LetterCharacterCount.exceedsKnownCharacterLimit("가가가", null, "UNKNOWN", "UNKNOWN")).isFalse();
    }
}
