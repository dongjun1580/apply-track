package com.applytrack.lettergeneration.application;

import com.applytrack.lettergeneration.domain.LetterGenerationLimits;
import java.time.Duration;

public interface LetterGenerationProvider {
    boolean available();

    String providerName();

    String modelName();

    GenerationProviderResult generate(GenerationPrompt prompt, Duration budget);

    default GenerationTransmissionPolicy transmissionPolicy() {
        return null;
    }

    default GenerationBillingPolicy policy() {
        return null;
    }

    default String policyVersion() {
        GenerationBillingPolicy policy = policy();
        return policy == null ? LetterGenerationLimits.POLICY_VERSION : policy.version();
    }
}
