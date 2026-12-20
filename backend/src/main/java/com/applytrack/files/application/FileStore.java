package com.applytrack.files.application;

import java.util.Optional;
import java.util.UUID;

public interface FileStore {
    Optional<StoredFile> findByOwnerAndRequest(UUID ownerId, UUID requestId);

    Optional<StoredFile> findOwned(UUID ownerId, UUID fileId);

    StoredFile reserve(UUID ownerId, UUID requestId, String originalName, String storageKey);

    FileInfo markReady(UUID ownerId, UUID fileId, String mediaType, long size, String sha256);

    void markFailed(UUID ownerId, UUID fileId);

    final class DuplicateRequest extends RuntimeException {
    }
}
