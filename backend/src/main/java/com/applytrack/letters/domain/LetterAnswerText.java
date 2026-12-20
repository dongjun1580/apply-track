package com.applytrack.letters.domain;

public final class LetterAnswerText {
    private LetterAnswerText() {
    }

    public static String normalize(String text) {
        if (text == null) {
            throw new IllegalArgumentException("answer text is required");
        }
        String normalized = text.replace("\r\n", "\n").replace('\r', '\n');
        if (normalized.length() > LetterLimits.MAX_ANSWER_LENGTH) {
            throw new IllegalArgumentException("answer text exceeds 20000 UTF-16 characters");
        }
        for (int index = 0; index < normalized.length(); index++) {
            char ch = normalized.charAt(index);
            if (Character.isISOControl(ch) && ch != '\n' && ch != '\t') {
                throw new IllegalArgumentException("answer text contains unsupported control characters");
            }
        }
        return normalized;
    }
}
