package com.applytrack.preparation.application;

import java.time.OffsetDateTime;
import java.util.UUID;

public record StoredCapture(
        UUID id,
        UUID applicationId,
        UUID ownerId,
        UUID fileId,
        UUID requestId,
        int position,
        OffsetDateTime removedAt,
        OffsetDateTime createdAt
) {
    public boolean removed() {
        return removedAt != null;
    }
}
