package com.applytrack.lettergeneration.adapter;

import com.applytrack.lettergeneration.application.GenerationPrompt;
import com.applytrack.lettergeneration.application.GenerationProviderResult;
import com.applytrack.lettergeneration.application.LetterGenerationProvider;
import java.time.Duration;

public final class UnavailableLetterGenerationProvider implements LetterGenerationProvider {
    public static final UnavailableLetterGenerationProvider INSTANCE = new UnavailableLetterGenerationProvider();

    private UnavailableLetterGenerationProvider() {
    }

    public boolean available() {
        return false;
    }

    public String providerName() {
        return "unavailable";
    }

    public String modelName() {
        return "unavailable";
    }

    public GenerationProviderResult generate(GenerationPrompt prompt, Duration budget) {
        throw new IllegalStateException("letter generation provider is unavailable");
    }
}
