package com.applytrack.lettergeneration.application;

import java.util.UUID;

public record GenerationPromptSource(
        String kind,
        UUID documentVersionId,
        UUID extractionId,
        String text
) {
}
