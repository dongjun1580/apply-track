package com.applytrack.lettergeneration.application;

public record GenerationUsage(long inputTokens, long outputTokens) {
    public GenerationUsage {
        if (inputTokens < 0 || outputTokens < 0
                || inputTokens > GenerationBillingPolicy.MAX_USAGE_TOKENS
                || outputTokens > GenerationBillingPolicy.MAX_USAGE_TOKENS) {
            throw new IllegalArgumentException("Generation usage is invalid");
        }
    }
}
