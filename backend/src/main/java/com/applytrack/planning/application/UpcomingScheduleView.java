package com.applytrack.planning.application;

import java.time.OffsetDateTime;
import java.util.UUID;

public record UpcomingScheduleView(
        UUID id,
        UUID applicationId,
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
        OffsetDateTime updatedAt,
        String companyName,
        String jobTitle
) {
}
