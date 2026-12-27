package com.applytrack.lettergeneration.application;

public final class GenerationProviderFailure extends RuntimeException {
    private final String code;
    private final boolean outcomeKnown;

    public GenerationProviderFailure(String code, boolean outcomeKnown) {
        super(code == null ? "PROVIDER_ERROR" : code);
        this.code = code;
        this.outcomeKnown = outcomeKnown;
    }

    public String code() {
        return code;
    }

    public boolean outcomeKnown() {
        return outcomeKnown;
    }
}
