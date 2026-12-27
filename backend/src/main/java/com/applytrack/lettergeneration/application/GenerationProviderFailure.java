package com.applytrack.lettergeneration.application;

public final class GenerationProviderFailure extends RuntimeException {
    private final String code;
    private final boolean outcomeKnown;

    public GenerationProviderFailure(String code, boolean outcomeKnown) {
        super(safeCode(code));
        this.code = safeCode(code);
        this.outcomeKnown = outcomeKnown;
    }

    private static String safeCode(String code) {
        return code != null && java.util.Set.of("PROVIDER_ERROR", "QUOTA_EXCEEDED", "BUDGET_EXCEEDED", "LIMIT_EXCEEDED", "OUTPUT_INVALID", "OUTPUT_LIMIT_EXCEEDED", "TIMEOUT", "WORKER_INTERRUPTED").contains(code) ? code : "PROVIDER_ERROR";
    }
    public String code() {
        return code;
    }

    public boolean outcomeKnown() {
        return outcomeKnown;
    }
}
