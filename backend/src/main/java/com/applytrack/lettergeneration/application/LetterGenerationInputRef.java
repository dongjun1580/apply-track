package com.applytrack.lettergeneration.application;

import java.util.UUID;

public record LetterGenerationInputRef(
        String kind,
        UUID documentVersionId,
        UUID extractionId,
        Long reviewRevision
) {
}
