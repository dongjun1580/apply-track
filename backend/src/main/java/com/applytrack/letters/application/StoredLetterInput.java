package com.applytrack.letters.application;

import java.util.UUID;

public record StoredLetterInput(
        String kind,
        UUID documentId,
        UUID documentVersionId,
        int versionNo,
        String documentTitle,
        UUID fileId
) {
}
