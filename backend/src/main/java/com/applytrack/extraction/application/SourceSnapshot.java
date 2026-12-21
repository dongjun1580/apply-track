package com.applytrack.extraction.application;

import java.time.Instant;
import java.util.UUID;

public record SourceSnapshot(
        UUID documentVersionId,
        UUID documentId,
        UUID ownerId,
        UUID fileId,
        int versionNo,
        String originalName,
        String mediaType,
        long fileSize,
        Instant fileCreatedAt
) {
}
