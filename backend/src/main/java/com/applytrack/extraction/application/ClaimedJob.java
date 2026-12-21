package com.applytrack.extraction.application;

import java.util.UUID;

public record ClaimedJob(
        UUID id,
        UUID ownerId,
        UUID fileId,
        String mediaType,
        UUID claimToken,
        long claimGeneration,
        String kind,
        UUID applicationId,
        UUID captureId
) {
    public ClaimedJob(
            UUID id,
            UUID ownerId,
            UUID fileId,
            String mediaType,
            UUID claimToken,
            long claimGeneration
    ) {
        this(id, ownerId, fileId, mediaType, claimToken, claimGeneration, "DOCUMENT_TEXT", null, null);
    }
}
