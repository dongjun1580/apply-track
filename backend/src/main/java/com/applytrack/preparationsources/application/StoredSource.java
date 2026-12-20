package com.applytrack.preparationsources.application;

import java.util.UUID;

public record StoredSource(
        String kind,
        UUID documentId,
        UUID documentVersionId,
        int versionNo,
        String documentTitle,
        boolean inLibrary,
        UUID ownerId,
        UUID fileId
) {
}
