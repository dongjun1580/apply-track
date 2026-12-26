package com.applytrack.lettergeneration.application;

import java.time.OffsetDateTime;
import java.util.UUID;

public record LetterGenerationSummary(
        UUID id,
        UUID applicationId,
        String status,
        long applicationRevision,
        long preparationRevision,
        String policyVersion,
        String providerName,
        String modelName,
        UUID retryOf,
        UUID importedLetterId,
        String failureCode,
        OffsetDateTime createdAt,
        OffsetDateTime startedAt,
        OffsetDateTime completedAt
) {
}
