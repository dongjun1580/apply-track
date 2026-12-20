package com.applytrack.letters.application;

import java.time.OffsetDateTime;
import java.util.UUID;

public record LetterSummary(
        UUID id,
        UUID applicationId,
        String origin,
        String status,
        OffsetDateTime confirmedAt,
        UUID parentLetterId,
        long revision,
        long preparationRevision,
        int questionCount,
        int inputCount,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
}
