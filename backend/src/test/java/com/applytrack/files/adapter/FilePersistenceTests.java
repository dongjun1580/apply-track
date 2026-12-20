package com.applytrack.files.adapter;

import com.applytrack.files.application.FileFailure;
import com.applytrack.files.application.FileStore;
import com.applytrack.files.application.StoredFile;
import com.applytrack.files.domain.FileStatus;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
class FilePersistenceTests {
    @DynamicPropertySource
    static void storageRoot(DynamicPropertyRegistry registry) throws Exception {
        registry.add("applytrack.files.root", () -> {
            try {
                return java.nio.file.Files.createTempDirectory("applytrack-file-store-").toString();
            } catch (Exception error) {
                throw new IllegalStateException(error);
            }
        });
    }

    @Autowired FileStore store;
    @Autowired JdbcTemplate jdbc;
    private final List<UUID> owners = new ArrayList<>();

    @AfterEach
    void cleanup() {
        for (UUID owner : owners) {
            jdbc.update("delete from file_asset where owner_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void reservationIsUniquePerOwnerAndReadyRowsStayImmutableToReplayLookup() {
        UUID owner = owner();
        UUID request = UUID.randomUUID();
        StoredFile reserved = store.reserve(owner, request, "resume.pdf", UUID.randomUUID().toString());
        assertThat(reserved.status()).isEqualTo(FileStatus.UPLOADING);
        assertThatThrownBy(() -> store.reserve(owner, request, "resume.pdf", UUID.randomUUID().toString()))
                .isInstanceOf(FileStore.DuplicateRequest.class);

        var ready = store.markReady(owner, reserved.id(), "application/pdf", 12,
                "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
        assertThat(ready.id()).isEqualTo(reserved.id());
        assertThat(store.findOwned(owner, reserved.id()).orElseThrow().status()).isEqualTo(FileStatus.READY);
        assertThatThrownBy(() -> store.markReady(owner, reserved.id(), "application/pdf", 12,
                "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"))
                .isInstanceOf(FileFailure.class);
        assertThat(store.findOwned(UUID.randomUUID(), reserved.id())).isEmpty();
    }

    @Test
    void failedReservationRemainsAndCannotBecomeReady() {
        UUID owner = owner();
        StoredFile reserved = store.reserve(owner, UUID.randomUUID(), "resume.pdf", UUID.randomUUID().toString());
        store.markFailed(owner, reserved.id());
        assertThat(store.findOwned(owner, reserved.id()).orElseThrow().status()).isEqualTo(FileStatus.FAILED);
        assertThatThrownBy(() -> store.markReady(owner, reserved.id(), "application/pdf", 12,
                "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"))
                .isInstanceOf(FileFailure.class);
    }

    @Test
    void readyImageMediaTypesCanBeStoredWhenSchemaAllowsThem() {
        UUID owner = owner();
        StoredFile png = store.reserve(owner, UUID.randomUUID(), "capture.png", UUID.randomUUID().toString());
        var readyPng = store.markReady(owner, png.id(), "image/png", 24,
                "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
        assertThat(readyPng.mediaType()).isEqualTo("image/png");

        StoredFile jpeg = store.reserve(owner, UUID.randomUUID(), "capture.jpeg", UUID.randomUUID().toString());
        var readyJpeg = store.markReady(owner, jpeg.id(), "image/jpeg", 32,
                "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb");
        assertThat(readyJpeg.mediaType()).isEqualTo("image/jpeg");
        assertThat(readyJpeg.originalName()).isEqualTo("capture.jpeg");
    }

    private UUID owner() {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into app_user(id) values(?)", id);
        owners.add(id);
        return id;
    }
}
