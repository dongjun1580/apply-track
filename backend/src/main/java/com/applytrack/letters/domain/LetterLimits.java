package com.applytrack.letters.domain;

public final class LetterLimits {
    public static final int MIN_QUESTIONS = 1;
    public static final int MAX_QUESTIONS = 30;
    public static final int MAX_ANSWER_LENGTH = 20_000;
    public static final int MAX_PAGE_SIZE = 100;
    public static final int MAX_REQUEST_BYTES = 8 * 1024 * 1024;

    private LetterLimits() {
    }
}
