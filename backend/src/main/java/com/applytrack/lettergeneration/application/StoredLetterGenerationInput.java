package com.applytrack.lettergeneration.application;

import java.util.UUID;

public record StoredLetterGenerationInput(
        String kind,
        UUID documentId,
        UUID documentVersionId,
        int versionNo,
        String documentTitle,
        UUID extractionId,
        long reviewRevision,
        UUID fileId
) {
}
