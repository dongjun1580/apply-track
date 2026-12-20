package com.applytrack.files.application;

import com.applytrack.files.domain.FileContentInspector;
import com.applytrack.files.domain.FileKind;
import com.applytrack.files.domain.FileStatus;
import com.applytrack.files.domain.OriginalFileName;
import com.applytrack.files.domain.VerifiedFileContent;
import java.io.IOException;
import java.io.InputStream;
import java.util.Objects;
import java.util.UUID;

public final class FileService implements FileOperations, ReadyFileQuery {
    private final FileStore store;
    private final FileStorage storage;

    public FileService(FileStore store, FileStorage storage) {
        this.store = Objects.requireNonNull(store, "FileStore is required");
        this.storage = Objects.requireNonNull(storage, "FileStorage is required");
    }

    public FileInfo upload(UUID ownerId, FileUpload upload) {
        if (ownerId == null || upload == null || upload.requestId() == null || upload.content() == null) {
            throw FileFailure.invalidFile();
        }
        FileKind expected;
        String originalName;
        try {
            originalName = OriginalFileName.requireSafe(upload.originalName());
            expected = OriginalFileName.requireSupportedExtension(originalName);
        } catch (IllegalArgumentException error) {
            throw FileFailure.fromValidation(error);
        }

        var existing = store.findByOwnerAndRequest(ownerId, upload.requestId());
        if (existing.isPresent()) {
            return replay(existing.get(), originalName, expected, upload.content());
        }

        String storageKey = UUID.randomUUID().toString();
        StoredFile reserved;
        try {
            reserved = store.reserve(ownerId, upload.requestId(), originalName, storageKey);
        } catch (FileStore.DuplicateRequest duplicate) {
            var winner = store.findByOwnerAndRequest(ownerId, upload.requestId())
                    .orElseThrow(FileFailure::storageUnavailable);
            return replay(winner, originalName, expected, upload.content());
        }

        IncomingFile incoming = null;
        boolean moved = false;
        try {
            incoming = storage.receive(upload.content());
            VerifiedFileContent verified = verify(expected, incoming);
            storage.commit(incoming, reserved.storageKey());
            moved = true;
            incoming = null;
            return store.markReady(ownerId, reserved.id(), verified.mediaType(), verified.size(), verified.sha256());
        } catch (RuntimeException error) {
            if (moved) {
                // Do not delete published bytes when the commit acknowledgement was lost.
                StoredFile observed;
                try {
                    observed = store.findOwned(ownerId, reserved.id()).orElse(null);
                } catch (RuntimeException unavailable) {
                    // Leave the object for reconciliation when database state is unknown.
                    throw FileFailure.storageUnavailable();
                }
                if (observed != null && observed.status() == FileStatus.READY) {
                    return observed.toInfo();
                }
            }
            compensate(ownerId, reserved, incoming, reserved.storageKey());
            throw mapFailure(error);
        }
    }

    public FileDownload download(UUID ownerId, UUID fileId) {
        StoredFile stored = requireReadyRecord(ownerId, fileId);
        try {
            return new FileDownload(stored.toInfo(), storage.openStored(stored.storageKey()));
        } catch (FileFailure error) {
            throw error;
        } catch (RuntimeException error) {
            throw FileFailure.storageUnavailable();
        }
    }

    public FileInfo requireReady(UUID ownerId, UUID fileId) {
        return requireReadyRecord(ownerId, fileId).toInfo();
    }

    private FileInfo replay(StoredFile existing, String originalName, FileKind expected, InputStream content) {
        if (existing.status() == FileStatus.UPLOADING) {
            throw FileFailure.uploadInProgress();
        }
        if (existing.status() == FileStatus.FAILED) {
            throw FileFailure.uploadFailed();
        }
        if (existing.status() != FileStatus.READY) {
            throw FileFailure.notFound();
        }
        IncomingFile incoming = null;
        try {
            incoming = storage.receive(content);
            VerifiedFileContent verified = verify(expected, incoming);
            if (!originalName.equals(existing.originalName())
                    || !verified.mediaType().equals(existing.mediaType())
                    || existing.size() == null
                    || verified.size() != existing.size()
                    || !verified.sha256().equals(existing.sha256())) {
                throw FileFailure.requestConflict();
            }
            return existing.toInfo();
        } catch (RuntimeException error) {
            throw mapFailure(error);
        } finally {
            if (incoming != null) {
                storage.discardIncoming(incoming);
            }
        }
    }

    private VerifiedFileContent verify(FileKind expected, IncomingFile incoming) {
        try (InputStream content = storage.openIncoming(incoming)) {
            var hashed = new FileContentInspector.InspectedBytes(
                    incoming.size(), incoming.sha256(), incoming.prefix(), incoming.prefixLength());
            FileKind kind = FileContentInspector.verifyType(expected, content, hashed);
            return new VerifiedFileContent(kind, incoming.size(), incoming.sha256());
        } catch (IllegalArgumentException error) {
            throw FileFailure.fromValidation(error);
        } catch (IOException error) {
            throw FileFailure.storageUnavailable();
        }
    }

    private StoredFile requireReadyRecord(UUID ownerId, UUID fileId) {
        if (ownerId == null || fileId == null) {
            throw FileFailure.notFound();
        }
        return store.findOwned(ownerId, fileId)
                .filter(file -> file.status() == FileStatus.READY)
                .orElseThrow(FileFailure::notFound);
    }

    private void compensate(UUID ownerId, StoredFile reserved, IncomingFile incoming, String storageKey) {
        if (incoming != null) {
            try {
                storage.discardIncoming(incoming);
            } catch (RuntimeException ignored) {
                // Keep the failed reservation even if temp cleanup fails.
            }
        }
        if (storageKey != null) {
            try {
                storage.discardStored(storageKey);
            } catch (RuntimeException ignored) {
                // READY is not published; leftover objects are a later cleanup concern.
            }
        }
        try {
            store.markFailed(ownerId, reserved.id());
        } catch (RuntimeException ignored) {
            // The row stays unpublished if the failure mark cannot be written.
        }
    }

    private static RuntimeException mapFailure(RuntimeException error) {
        if (error instanceof FileFailure failure) {
            return failure;
        }
        if (error instanceof IllegalArgumentException invalid) {
            return FileFailure.fromValidation(invalid);
        }
        return FileFailure.storageUnavailable();
    }
}
