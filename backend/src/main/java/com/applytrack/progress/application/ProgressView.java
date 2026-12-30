package com.applytrack.progress.application;

import java.time.OffsetDateTime;
import java.util.UUID;

public record ProgressView(
        UUID applicationId,
        String companyName,
        String postingTitle,
        String submissionStatus,
        String overallStatus,
        long revision,
        OffsetDateTime updatedAt
) {
}
