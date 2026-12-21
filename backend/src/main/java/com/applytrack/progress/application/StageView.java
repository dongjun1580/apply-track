package com.applytrack.progress.application;

import java.time.OffsetDateTime;
import java.util.UUID;

public record StageView(
        UUID id,
        UUID applicationId,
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
