package com.applytrack.files.application;

import com.applytrack.files.domain.FileStatus;
import java.time.Instant;
import java.util.UUID;

public record StoredFile(
        UUID id,
        UUID ownerId,
        UUID requestId,
        String originalName,
        String storageKey,
        FileStatus status,
        Long size,
        String mediaType,
        String sha256,
        Instant createdAt
) {
    public FileInfo toInfo() {
        if (status != FileStatus.READY || size == null || mediaType == null) {
            throw FileFailure.notFound();
        }
        return new FileInfo(id, originalName, mediaType, size, createdAt);
    }
}
