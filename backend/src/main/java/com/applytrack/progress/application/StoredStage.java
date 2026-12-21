package com.applytrack.progress.application;

import java.time.OffsetDateTime;
import java.util.UUID;

public record StoredStage(
        UUID id,
        UUID applicationId,
        UUID ownerId,
        UUID requestId,
        String creationFingerprint,
        String kind,
        String title,
        String result,
        int position,
        long revision,
        OffsetDateTime hiddenAt,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
}
