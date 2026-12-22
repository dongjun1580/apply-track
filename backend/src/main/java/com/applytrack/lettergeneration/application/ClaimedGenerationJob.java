package com.applytrack.lettergeneration.application;

import java.util.UUID;

public record ClaimedGenerationJob(
        UUID id,
        UUID applicationId,
        UUID ownerId,
        UUID claimToken,
        long claimGeneration
) {
}
