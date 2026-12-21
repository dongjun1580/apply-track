package com.applytrack.planning.application;

import java.time.OffsetDateTime;
import java.util.UUID;

public record StoredSchedule(
        UUID id,
        UUID applicationId,
        UUID ownerId,
        UUID requestId,
        String creationFingerprint,
        UUID stageId,
        String stageTitle,
        boolean stageHidden,
        String title,
        OffsetDateTime startsAt,
        String timeZone,
        String location,
        String joinUrl,
        String materials,
        String notes,
        String status,
        OffsetDateTime completedAt,
        long revision,
        OffsetDateTime hiddenAt,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
}
