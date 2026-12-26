package com.applytrack.lettergeneration.application;

import com.applytrack.files.application.FileInfo;
import java.util.UUID;

public record LetterGenerationInputView(
        String kind,
        UUID documentId,
        UUID documentVersionId,
        int versionNo,
        String documentTitle,
        UUID extractionId,
        long reviewRevision,
        FileInfo file
) {
}
