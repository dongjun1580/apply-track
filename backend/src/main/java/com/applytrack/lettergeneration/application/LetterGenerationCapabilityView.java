package com.applytrack.lettergeneration.application;

public record LetterGenerationCapabilityView(
        boolean available,
        String policyVersion,
        String providerName,
        String modelName,
        GenerationBillingPolicy policy,
        GenerationBudgetStatus budget
) {
    public LetterGenerationCapabilityView(
            boolean available,
            String policyVersion,
            String providerName,
            String modelName
    ) {
        this(available, policyVersion, providerName, modelName, null, null);
    }
}
