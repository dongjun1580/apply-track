package com.applytrack.progress.application;

import java.time.OffsetDateTime;
import java.util.UUID;

public record StoredProgress(
        UUID applicationId,
        UUID ownerId,
        String submissionStatus,
        String overallStatus,
        long overallRevision,
        OffsetDateTime overallUpdatedAt
) {
}
