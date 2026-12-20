package com.applytrack.files.adapter;

import com.applytrack.files.FileFixtures;
import com.applytrack.files.adapter.storage.LocalFileStorage;
import com.applytrack.files.application.FileFailure;
import com.applytrack.files.application.IncomingFile;
import java.io.ByteArrayInputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LocalFileStorageTests {
    @TempDir Path root;

    @Test
    void writesTempThenMovesAtomicallyWithoutUsingUserPaths() throws Exception {
        var storage = new LocalFileStorage(root);
        byte[] pdf = FileFixtures.pdf();
        IncomingFile incoming = storage.receive(new ByteArrayInputStream(pdf));
        String key = UUID.randomUUID().toString();
        storage.commit(incoming, key);
        try (var content = storage.openStored(key)) {
            assertThat(content.readAllBytes()).isEqualTo(pdf);
        }
        assertThat(Files.list(root.resolve("objects")).map(path -> path.getFileName().toString()).toList())
                .containsExactly(key);
        assertThat(root.toString()).doesNotContain("resume.pdf");
    }

    @Test
    void refusesOverwriteAndCleansOwnedTempOnFailure() throws Exception {
        var storage = new LocalFileStorage(root);
        IncomingFile first = storage.receive(new ByteArrayInputStream(FileFixtures.pdf("one")));
        String key = UUID.randomUUID().toString();
        storage.commit(first, key);
        IncomingFile second = storage.receive(new ByteArrayInputStream(FileFixtures.pdf("two")));
        assertThatThrownBy(() -> storage.commit(second, key))
                .isInstanceOf(FileFailure.class)
                .extracting(error -> ((FileFailure) error).code())
                .isEqualTo(FileFailure.Code.FILE_STORAGE_UNAVAILABLE);
        storage.discardIncoming(second);
        try (var listing = Files.list(root.resolve("tmp"))) {
            assertThat(listing.toList()).isEmpty();
        }
        try (var content = storage.openStored(key)) {
            assertThat(content.readAllBytes()).isEqualTo(FileFixtures.pdf("one"));
        }
    }

    @Test
    void concurrentFirstUploadsCanPrepareTheSamePrivateDirectories() throws Exception {
        var shared = new LocalFileStorage(root.resolve("parallel"));
        var start = new java.util.concurrent.CyclicBarrier(2);
        try (var workers = java.util.concurrent.Executors.newFixedThreadPool(2)) {
            java.util.concurrent.Callable<String> upload = () -> {
                start.await(10, java.util.concurrent.TimeUnit.SECONDS);
                var incoming = shared.receive(new ByteArrayInputStream(FileFixtures.pdf()));
                var key = java.util.UUID.randomUUID().toString();
                shared.commit(incoming, key);
                return key;
            };
            var first = workers.submit(upload);
            var second = workers.submit(upload);
            for (var result : java.util.List.of(first, second)) {
                try (var content = shared.openStored(result.get(10, java.util.concurrent.TimeUnit.SECONDS))) {
                    assertThat(content.readAllBytes()).isEqualTo(FileFixtures.pdf());
                }
            }
        }
    }

    @Test
    void rejectsSymlinkEscapeAndUnusableRoot() throws Exception {
        Path outside = Files.createTempDirectory("applytrack-outside-");
        Path linkedRoot = root.resolve("linked");
        Files.createSymbolicLink(linkedRoot, outside);
        assertThatThrownBy(() -> new LocalFileStorage(linkedRoot).receive(new ByteArrayInputStream(FileFixtures.pdf())))
                .isInstanceOf(FileFailure.class);

        Path fileRoot = root.resolve("not-a-directory");
        Files.writeString(fileRoot, "nope");
        assertThatThrownBy(() -> new LocalFileStorage(fileRoot).receive(new ByteArrayInputStream(FileFixtures.pdf())))
                .isInstanceOf(FileFailure.class)
                .extracting(error -> ((FileFailure) error).code())
                .isEqualTo(FileFailure.Code.FILE_STORAGE_UNAVAILABLE);
    }
}
