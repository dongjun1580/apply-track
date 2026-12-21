package com.applytrack.extraction.application;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record StoredExtraction(
        UUID id,
        UUID ownerId,
        String kind,
        UUID documentId,
        UUID documentVersionId,
        UUID fileId,
        int versionNo,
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
        Integer pageCount,
        String completeness,
        List<String> warnings,
        String failureCode,
        boolean reviewed,
        long revision,
        OffsetDateTime reviewedAt,
        OffsetDateTime createdAt,
        OffsetDateTime startedAt,
        OffsetDateTime finishedAt
) {
}
