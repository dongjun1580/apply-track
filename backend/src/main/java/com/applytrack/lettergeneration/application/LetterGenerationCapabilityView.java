package com.applytrack.lettergeneration.application;

public record LetterGenerationCapabilityView(
        boolean available,
        String policyVersion,
        String providerName,
        String modelName
) {
}
