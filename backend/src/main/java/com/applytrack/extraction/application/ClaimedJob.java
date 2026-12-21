package com.applytrack.extraction.application;

import java.util.UUID;

public record ClaimedJob(
        UUID id,
        UUID ownerId,
        UUID fileId,
        String mediaType,
        UUID claimToken,
        long claimGeneration
) {
}
