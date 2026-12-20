package com.applytrack.documents.application;

import java.time.OffsetDateTime;
import java.util.UUID;

public record StoredSubmitted(
        UUID id,
        UUID applicationId,
        UUID ownerId,
        String kind,
        UUID documentId,
        UUID documentVersionId,
        int versionNo,
        String documentTitle,
        UUID fileId,
        UUID requestId,
        String requestFingerprint,
        OffsetDateTime createdAt
) {
}
