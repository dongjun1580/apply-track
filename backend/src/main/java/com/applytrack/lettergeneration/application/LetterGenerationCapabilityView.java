package com.applytrack.lettergeneration.application;

public record LetterGenerationCapabilityView(
        boolean available,
        String policyVersion,
        String providerName,
        String modelName,
        GenerationBillingPolicy policy,
        GenerationBudgetStatus budget
,
        GenerationTransmissionPolicy transmissionPolicy
) {
    public LetterGenerationCapabilityView(
        boolean available,
        String policyVersion,
        String providerName,
        String modelName,
        GenerationBillingPolicy policy,
        GenerationBudgetStatus budget
    ) {
        this(available, policyVersion, providerName, modelName, policy, budget, null);
    }

    public LetterGenerationCapabilityView(
            boolean available,
            String policyVersion,
            String providerName,
            String modelName
    ) {
        this(available, policyVersion, providerName, modelName, null, null);
    }
}
