package com.applytrack.planning.application;

import java.time.OffsetDateTime;
import java.util.UUID;

public record TaskView(
        UUID id,
        UUID applicationId,
        String title,
        String linkUrl,
        String notes,
        String status,
        OffsetDateTime completedAt,
        long revision,
        OffsetDateTime hiddenAt,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
}
