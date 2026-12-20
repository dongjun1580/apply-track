package com.applytrack.preparation.domain;

public final class QuestionPrompt {
    public static final int MAX_LENGTH = 5000;

    private QuestionPrompt() {
    }

    public static String normalize(String prompt) {
        if (prompt == null) {
            throw new IllegalArgumentException("prompt is required");
        }
        String trimmed = prompt.trim();
        if (trimmed.isEmpty() || trimmed.length() > MAX_LENGTH) {
            throw new IllegalArgumentException("prompt must be 1 to 5000 characters");
        }
        return trimmed;
    }
}
