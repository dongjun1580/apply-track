package com.applytrack.lettergeneration.application;

import java.time.Duration;

public interface LetterGenerationProvider {
    boolean available();

    String providerName();

    String modelName();

    GenerationProviderResult generate(GenerationPrompt prompt, Duration budget);
}
