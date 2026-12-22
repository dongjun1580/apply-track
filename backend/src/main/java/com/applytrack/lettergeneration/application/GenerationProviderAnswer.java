package com.applytrack.lettergeneration.application;

import java.util.List;
import java.util.UUID;

public record GenerationProviderAnswer(
        UUID questionId,
        String text,
        List<String> usedSourceKinds
) {
}
