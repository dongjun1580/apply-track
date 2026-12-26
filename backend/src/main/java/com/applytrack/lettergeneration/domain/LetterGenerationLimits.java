package com.applytrack.lettergeneration.domain;

import java.time.Duration;

public final class LetterGenerationLimits {
    public static final String POLICY_VERSION = "letter-generation-v1";
    public static final String PIPELINE_VERSION = "letter-generation-v1";
    public static final int MIN_QUESTIONS = 1;
    public static final int MAX_QUESTIONS = 30;
    public static final int MAX_INPUT_UTF16 = 100_000;
    public static final int MAX_ANSWER_LENGTH = 20_000;
    public static final int MAX_PAGE_SIZE = 100;
    public static final int DEFAULT_PAGE_SIZE = 20;
    public static final int MAX_REQUEST_BYTES = 1024 * 1024;
    public static final int MAX_DETAIL_BYTES = 8 * 1024 * 1024;
    public static final int MAX_CLAIMS = 3;
    public static final int MAX_PENDING_PER_OWNER = 1;
    public static final Duration CALL_BUDGET = Duration.ofSeconds(90);
    public static final Duration LEASE = Duration.ofSeconds(120);

    private LetterGenerationLimits() {
    }
}
