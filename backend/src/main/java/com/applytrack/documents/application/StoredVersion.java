package com.applytrack.documents.application;

import java.time.OffsetDateTime;
import java.util.UUID;

public record StoredVersion(
        UUID id,
        UUID documentId,
        UUID ownerId,
        UUID fileId,
        int versionNo,
        UUID requestId,
        String documentKind,
        String documentTitle,
        boolean inLibrary,
        OffsetDateTime createdAt
) {
}
