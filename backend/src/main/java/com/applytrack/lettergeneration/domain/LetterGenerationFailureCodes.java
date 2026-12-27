package com.applytrack.lettergeneration.domain;

import java.util.Set;

public final class LetterGenerationFailureCodes {
    public static final String QUOTA_EXCEEDED = "QUOTA_EXCEEDED";
    public static final String OUTPUT_INVALID = "OUTPUT_INVALID";
    public static final String OUTPUT_LIMIT_EXCEEDED = "OUTPUT_LIMIT_EXCEEDED";
    public static final String LIMIT_EXCEEDED = "LIMIT_EXCEEDED";
    public static final String BUDGET_EXCEEDED = "BUDGET_EXCEEDED";
    public static final String PROVIDER_ERROR = "PROVIDER_ERROR";
    public static final String TIMEOUT = "TIMEOUT";
    public static final String WORKER_INTERRUPTED = "WORKER_INTERRUPTED";

    private static final Set<String> ALLOWED = Set.of(
            QUOTA_EXCEEDED,
            OUTPUT_INVALID,
            OUTPUT_LIMIT_EXCEEDED,
            LIMIT_EXCEEDED,
            BUDGET_EXCEEDED,
            PROVIDER_ERROR,
            TIMEOUT,
            WORKER_INTERRUPTED
    );

    private LetterGenerationFailureCodes() {
    }

    public static String safe(String code) {
        return ALLOWED.contains(code) ? code : PROVIDER_ERROR;
    }
}
