package com.applytrack.letters.domain;

public final class LetterCharacterCount {
    private LetterCharacterCount() {
    }

    public static boolean isUnicodeWhiteSpace(int codePoint) {
        return (codePoint >= 0x0009 && codePoint <= 0x000D)
                || codePoint == 0x0020
                || codePoint == 0x0085
                || codePoint == 0x00A0
                || codePoint == 0x1680
                || (codePoint >= 0x2000 && codePoint <= 0x200A)
                || codePoint == 0x2028
                || codePoint == 0x2029
                || codePoint == 0x202F
                || codePoint == 0x205F
                || codePoint == 0x3000;
    }

    public static boolean isBlank(String text) {
        if (text == null) {
            return true;
        }
        return text.codePoints().allMatch(LetterCharacterCount::isUnicodeWhiteSpace);
    }

    public static int codePoints(String text) {
        if (text == null) {
            return 0;
        }
        return text.codePointCount(0, text.length());
    }

    public static int withoutWhiteSpace(String text) {
        if (text == null) {
            return 0;
        }
        return (int) text.codePoints().filter(codePoint -> !isUnicodeWhiteSpace(codePoint)).count();
    }

    public static int utf8Bytes(String text) {
        if (text == null) {
            return 0;
        }
        return text.getBytes(java.nio.charset.StandardCharsets.UTF_8).length;
    }

    public static boolean exceedsKnownCharacterLimit(
            String text,
            Integer limitValue,
            String limitUnit,
            String spacePolicy
    ) {
        if (limitValue == null || !"CHARACTERS".equals(limitUnit)) {
            return false;
        }
        int counted;
        if ("INCLUDED".equals(spacePolicy)) {
            counted = codePoints(text);
        } else if ("EXCLUDED".equals(spacePolicy)) {
            counted = withoutWhiteSpace(text);
        } else {
            return false;
        }
        return counted > limitValue;
    }
}
