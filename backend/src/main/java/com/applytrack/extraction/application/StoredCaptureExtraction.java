package com.applytrack.extraction.application;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record StoredCaptureExtraction(
        UUID id,
        UUID ownerId,
        UUID applicationId,
        UUID captureId,
        UUID fileId,
        String originalName,
        String mediaType,
        long fileSize,
        Instant fileCreatedAt,
        UUID requestId,
        String creationFingerprint,
        UUID retryOf,
        String status,
        String engine,
        String pipelineVersion,
        Integer charCount,
        String completeness,
        List<String> warnings,
        String failureCode,
        long revision,
        OffsetDateTime createdAt,
        OffsetDateTime startedAt,
        OffsetDateTime finishedAt,
        boolean sourceHidden
) {
}
