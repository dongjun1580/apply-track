package com.applytrack.documents.application;

import java.time.OffsetDateTime;
import java.util.UUID;

public record StoredDocument(
        UUID id,
        UUID ownerId,
        UUID requestId,
        String kind,
        String title,
        boolean inLibrary,
        long revision,
        String creationFingerprint,
        StoredVersion latestVersion,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
}
