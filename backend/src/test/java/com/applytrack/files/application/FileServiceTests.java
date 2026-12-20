package com.applytrack.files.application;

import com.applytrack.files.FileFixtures;
import com.applytrack.files.domain.FileStatus;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class FileServiceTests {
    private MemoryStore store;
    private MemoryStorage storage;
    private FileService service;
    private UUID owner;

    @BeforeEach
    void prepare() {
        store = new MemoryStore();
        storage = new MemoryStorage();
        service = new FileService(store, storage);
        owner = UUID.randomUUID();
    }

    @Test
    void uploadThenReadyQueryReturnsMetadataWithoutPath() throws Exception {
        byte[] pdf = FileFixtures.pdf();
        UUID request = UUID.randomUUID();
        FileInfo saved = service.upload(owner, new FileUpload(request, "resume.pdf", new ByteArrayInputStream(pdf)));
        assertThat(saved.originalName()).isEqualTo("resume.pdf");
        assertThat(saved.mediaType()).isEqualTo("application/pdf");
        assertThat(saved.size()).isEqualTo(pdf.length);
        assertThat(service.requireReady(owner, saved.id())).isEqualTo(saved);
        try (InputStream content = service.download(owner, saved.id()).content()) {
            assertThat(content.readAllBytes()).isEqualTo(pdf);
        }
        assertThat(storage.objects.values().iterator().next()).isEqualTo(pdf);
    }

    @Test
    void uploadKeepsOriginalPngAndJpegBytesAndDeterministicMediaType() throws Exception {
        byte[] png = FileFixtures.png();
        FileInfo pngSaved = service.upload(owner, new FileUpload(UUID.randomUUID(), "capture.png",
                new ByteArrayInputStream(png)));
        assertThat(pngSaved.mediaType()).isEqualTo("image/png");
        assertThat(pngSaved.size()).isEqualTo(png.length);
        try (InputStream content = service.download(owner, pngSaved.id()).content()) {
            assertThat(content.readAllBytes()).isEqualTo(png);
        }

        byte[] jpeg = FileFixtures.jpeg();
        FileInfo jpegSaved = service.upload(owner, new FileUpload(UUID.randomUUID(), "capture.jpeg",
                new ByteArrayInputStream(jpeg)));
        assertThat(jpegSaved.originalName()).isEqualTo("capture.jpeg");
        assertThat(jpegSaved.mediaType()).isEqualTo("image/jpeg");
        try (InputStream content = service.download(owner, jpegSaved.id()).content()) {
            assertThat(content.readAllBytes()).isEqualTo(jpeg);
        }

        assertThatThrownBy(() -> service.upload(owner, new FileUpload(UUID.randomUUID(), "capture.jpg",
                new ByteArrayInputStream(png))))
                .isInstanceOf(FileFailure.class)
                .extracting(error -> ((FileFailure) error).code())
                .isEqualTo(FileFailure.Code.UNSUPPORTED_FILE);
    }

    @Test
    void readyReplayRequiresTheSameValidatedBytes() throws Exception {
        byte[] pdf = FileFixtures.pdf("same-length-a");
        UUID request = UUID.randomUUID();
        FileInfo first = service.upload(owner, new FileUpload(request, "resume.pdf", new ByteArrayInputStream(pdf)));
        FileInfo replay = service.upload(owner, new FileUpload(request, "resume.pdf", new ByteArrayInputStream(pdf)));
        assertThat(replay.id()).isEqualTo(first.id());

        byte[] different = FileFixtures.pdf("same-length-b");
        assertThat(different.length).isEqualTo(pdf.length);
        assertThatThrownBy(() -> service.upload(owner, new FileUpload(request, "resume.pdf", new ByteArrayInputStream(different))))
                .isInstanceOf(FileFailure.class)
                .extracting(error -> ((FileFailure) error).code())
                .isEqualTo(FileFailure.Code.REQUEST_CONFLICT);
    }

    @Test
    void uploadingAndFailedStatesRejectRetriesAndForeignReadyLooksMissing() throws Exception {
        UUID request = UUID.randomUUID();
        UUID uploadingId = UUID.randomUUID();
        store.rows.put(uploadingId, new StoredFile(uploadingId, owner, request, "resume.pdf",
                UUID.randomUUID().toString(), FileStatus.UPLOADING, null, null, null, Instant.now()));
        assertThatThrownBy(() -> service.upload(owner, new FileUpload(request, "resume.pdf",
                new ByteArrayInputStream(FileFixtures.pdf()))))
                .extracting(error -> ((FileFailure) error).code())
                .isEqualTo(FileFailure.Code.UPLOAD_IN_PROGRESS);
        assertThatThrownBy(() -> service.requireReady(owner, uploadingId))
                .extracting(error -> ((FileFailure) error).code())
                .isEqualTo(FileFailure.Code.FILE_NOT_FOUND);

        UUID failedRequest = UUID.randomUUID();
        UUID failedId = UUID.randomUUID();
        store.rows.put(failedId, new StoredFile(failedId, owner, failedRequest, "resume.pdf",
                UUID.randomUUID().toString(), FileStatus.FAILED, null, null, null, Instant.now()));
        assertThatThrownBy(() -> service.upload(owner, new FileUpload(failedRequest, "resume.pdf",
                new ByteArrayInputStream(FileFixtures.pdf()))))
                .extracting(error -> ((FileFailure) error).code())
                .isEqualTo(FileFailure.Code.UPLOAD_FAILED);

        FileInfo saved = service.upload(owner, new FileUpload(UUID.randomUUID(), "resume.pdf",
                new ByteArrayInputStream(FileFixtures.pdf())));
        assertThatThrownBy(() -> service.requireReady(UUID.randomUUID(), saved.id()))
                .extracting(error -> ((FileFailure) error).code())
                .isEqualTo(FileFailure.Code.FILE_NOT_FOUND);
    }

    @Test
    void commitFailureCompensatesTempAndMarksFailed() {
        storage.failCommit = true;
        UUID request = UUID.randomUUID();
        assertThatThrownBy(() -> service.upload(owner, new FileUpload(request, "resume.pdf",
                new ByteArrayInputStream(FileFixtures.pdf()))))
                .extracting(error -> ((FileFailure) error).code())
                .isEqualTo(FileFailure.Code.FILE_STORAGE_UNAVAILABLE);
        StoredFile failed = store.findByOwnerAndRequest(owner, request).orElseThrow();
        assertThat(failed.status()).isEqualTo(FileStatus.FAILED);
        assertThat(storage.incoming).isEmpty();
        assertThat(storage.objects).isEmpty();
        assertThatThrownBy(() -> service.download(owner, failed.id()))
                .extracting(error -> ((FileFailure) error).code())
                .isEqualTo(FileFailure.Code.FILE_NOT_FOUND);
    }

    @Test
    void failedReadyTransactionCompensatesButLostAcknowledgementKeepsPublishedBytes() throws Exception {
        store.failBeforeReady = true;
        UUID failedRequest = UUID.randomUUID();
        assertThatThrownBy(() -> service.upload(owner, new FileUpload(failedRequest, "resume.pdf",
                new ByteArrayInputStream(FileFixtures.pdf())))).isInstanceOf(FileFailure.class);
        assertThat(store.findByOwnerAndRequest(owner, failedRequest).orElseThrow().status()).isEqualTo(FileStatus.FAILED);
        assertThat(storage.objects).isEmpty();
        store.failBeforeReady = false;
        store.loseReadyAcknowledgement = true;
        var saved = service.upload(owner, new FileUpload(UUID.randomUUID(), "resume.pdf",
                new ByteArrayInputStream(FileFixtures.pdf())));
        assertThat(service.requireReady(owner, saved.id()).id()).isEqualTo(saved.id());
        try (var downloaded = service.download(owner, saved.id()).content()) {
            assertThat(downloaded.readAllBytes()).isEqualTo(FileFixtures.pdf());
        }
    }

    @Test
    void unknownCommitOutcomePreservesBytesUntilDatabaseCanBeReadAgain() {
        store.loseReadyAcknowledgement = true;
        store.failReadAfterReady = true;
        UUID request = UUID.randomUUID();
        assertThatThrownBy(() -> service.upload(owner, new FileUpload(request, "resume.pdf",
                new ByteArrayInputStream(FileFixtures.pdf())))).isInstanceOf(FileFailure.class);
        assertThat(storage.objects).hasSize(1);
        store.readUnavailable = false;
        var recovered = service.upload(owner, new FileUpload(request, "resume.pdf",
                new ByteArrayInputStream(FileFixtures.pdf())));
        assertThat(service.requireReady(owner, recovered.id()).id()).isEqualTo(recovered.id());
        assertThat(storage.objects).hasSize(1);
    }

    private static final class MemoryStore implements FileStore {
        private final Map<UUID, StoredFile> rows = new ConcurrentHashMap<>();
        private boolean failBeforeReady;
        private boolean loseReadyAcknowledgement;
        private boolean failReadAfterReady;
        private boolean readUnavailable;

        public Optional<StoredFile> findByOwnerAndRequest(UUID ownerId, UUID requestId) {
            return rows.values().stream()
                    .filter(row -> row.ownerId().equals(ownerId) && row.requestId().equals(requestId))
                    .findFirst();
        }

        public Optional<StoredFile> findOwned(UUID ownerId, UUID fileId) {
            if (readUnavailable) throw FileFailure.storageUnavailable();
            return Optional.ofNullable(rows.get(fileId)).filter(row -> row.ownerId().equals(ownerId));
        }

        public StoredFile reserve(UUID ownerId, UUID requestId, String originalName, String storageKey) {
            if (findByOwnerAndRequest(ownerId, requestId).isPresent()) {
                throw new DuplicateRequest();
            }
            StoredFile reserved = new StoredFile(UUID.randomUUID(), ownerId, requestId, originalName, storageKey,
                    FileStatus.UPLOADING, null, null, null, Instant.parse("2026-12-20T00:00:00Z"));
            rows.put(reserved.id(), reserved);
            return reserved;
        }

        public FileInfo markReady(UUID ownerId, UUID fileId, String mediaType, long size, String sha256) {
            if (failBeforeReady) throw FileFailure.storageUnavailable();
            StoredFile current = findOwned(ownerId, fileId).orElseThrow();
            StoredFile ready = new StoredFile(current.id(), ownerId, current.requestId(), current.originalName(),
                    current.storageKey(), FileStatus.READY, size, mediaType, sha256, current.createdAt());
            rows.put(fileId, ready);
            if (loseReadyAcknowledgement) {
                readUnavailable = failReadAfterReady;
                throw FileFailure.storageUnavailable();
            }
            return ready.toInfo();
        }

        public void markFailed(UUID ownerId, UUID fileId) {
            findOwned(ownerId, fileId).ifPresent(current -> {
                if (current.status() == FileStatus.UPLOADING) {
                    rows.put(fileId, new StoredFile(current.id(), ownerId, current.requestId(), current.originalName(),
                            current.storageKey(), FileStatus.FAILED, current.size(), current.mediaType(),
                            current.sha256(), current.createdAt()));
                }
            });
        }
    }

    private static final class MemoryStorage implements FileStorage {
        private final Map<String, byte[]> incoming = new ConcurrentHashMap<>();
        private final Map<String, byte[]> objects = new ConcurrentHashMap<>();
        private boolean failCommit;

        public IncomingFile receive(InputStream content) {
            try {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                content.transferTo(out);
                byte[] bytes = out.toByteArray();
                if (bytes.length == 0) {
                    throw FileFailure.invalidFile();
                }
                String token = UUID.randomUUID() + ".part";
                incoming.put(token, bytes);
                byte[] prefix = new byte[Math.min(8, bytes.length)];
                System.arraycopy(bytes, 0, prefix, 0, prefix.length);
                String sha = HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes));
                return new IncomingFile(token, bytes.length, sha, prefix, prefix.length);
            } catch (FileFailure error) {
                throw error;
            } catch (Exception error) {
                throw FileFailure.storageUnavailable();
            }
        }

        public InputStream openIncoming(IncomingFile incomingFile) {
            byte[] bytes = incoming.get(incomingFile.token());
            if (bytes == null) {
                throw FileFailure.storageUnavailable();
            }
            return new ByteArrayInputStream(bytes);
        }

        public void commit(IncomingFile incomingFile, String storageKey) {
            if (failCommit) {
                throw FileFailure.storageUnavailable();
            }
            byte[] bytes = incoming.remove(incomingFile.token());
            if (bytes == null || objects.containsKey(storageKey)) {
                throw FileFailure.storageUnavailable();
            }
            objects.put(storageKey, bytes);
        }

        public InputStream openStored(String storageKey) {
            byte[] bytes = objects.get(storageKey);
            if (bytes == null) {
                throw FileFailure.storageUnavailable();
            }
            return new ByteArrayInputStream(bytes);
        }

        public void discardIncoming(IncomingFile incomingFile) {
            if (incomingFile != null) {
                incoming.remove(incomingFile.token());
            }
        }

        public void discardStored(String storageKey) {
            objects.remove(storageKey);
        }
    }
}
