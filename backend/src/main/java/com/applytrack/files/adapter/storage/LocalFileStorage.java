package com.applytrack.files.adapter.storage;

import com.applytrack.files.application.FileFailure;
import com.applytrack.files.application.FileStorage;
import com.applytrack.files.application.IncomingFile;
import com.applytrack.files.domain.FileLimits;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.file.FileAlreadyExistsException;
import java.nio.file.Files;
import java.nio.file.LinkOption;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.nio.file.StandardOpenOption;
import java.security.DigestOutputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.UUID;
import java.util.regex.Pattern;

public final class LocalFileStorage implements FileStorage {
    private static final Pattern STORAGE_KEY = Pattern.compile(
            "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$");
    private static final Pattern INCOMING_TOKEN = Pattern.compile(
            "^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.part$");

    private final Path root;

    public LocalFileStorage(Path configuredRoot) {
        if (configuredRoot == null) {
            throw FileFailure.storageUnavailable();
        }
        this.root = configuredRoot.toAbsolutePath().normalize();
    }

    public IncomingFile receive(InputStream content) {
        if (content == null) {
            throw FileFailure.invalidFile();
        }
        prepareRoot();
        String token = UUID.randomUUID() + ".part";
        Path temp = incomingPath(token);
        MessageDigest digest = sha256();
        byte[] prefix = new byte[8];
        int prefixLength = 0;
        long size = 0;
        try (OutputStream file = Files.newOutputStream(temp, StandardOpenOption.CREATE_NEW, StandardOpenOption.WRITE);
             DigestOutputStream out = new DigestOutputStream(file, digest)) {
            byte[] buffer = new byte[8192];
            int read;
            while ((read = content.read(buffer)) != -1) {
                if (size + read > FileLimits.MAX_BYTES) {
                    throw FileFailure.tooLarge();
                }
                if (prefixLength < prefix.length) {
                    int copy = Math.min(read, prefix.length - prefixLength);
                    System.arraycopy(buffer, 0, prefix, prefixLength, copy);
                    prefixLength += copy;
                }
                out.write(buffer, 0, read);
                size += read;
            }
        } catch (FileFailure error) {
            deleteQuietly(temp);
            throw error;
        } catch (IOException error) {
            deleteQuietly(temp);
            throw FileFailure.storageUnavailable();
        }
        if (size == 0) {
            deleteQuietly(temp);
            throw FileFailure.invalidFile();
        }
        requireRegularFile(temp);
        return new IncomingFile(token, size, HexFormat.of().formatHex(digest.digest()), prefix, prefixLength);
    }

    public InputStream openIncoming(IncomingFile incoming) {
        Path temp = incomingPath(requireIncoming(incoming).token());
        requireRegularFile(temp);
        try {
            return Files.newInputStream(temp, StandardOpenOption.READ, LinkOption.NOFOLLOW_LINKS);
        } catch (IOException error) {
            throw FileFailure.storageUnavailable();
        }
    }

    public void commit(IncomingFile incoming, String storageKey) {
        Path temp = incomingPath(requireIncoming(incoming).token());
        Path target = storedPath(storageKey);
        requireRegularFile(temp);
        if (Files.exists(target, LinkOption.NOFOLLOW_LINKS)) {
            throw FileFailure.storageUnavailable();
        }
        try {
            Files.move(temp, target, StandardCopyOption.ATOMIC_MOVE);
        } catch (FileAlreadyExistsException error) {
            throw FileFailure.storageUnavailable();
        } catch (IOException error) {
            throw FileFailure.storageUnavailable();
        }
        requireRegularFile(target);
        requireContained(target);
    }

    public InputStream openStored(String storageKey) {
        Path target = storedPath(storageKey);
        requireRegularFile(target);
        try {
            return Files.newInputStream(target, StandardOpenOption.READ, LinkOption.NOFOLLOW_LINKS);
        } catch (IOException error) {
            throw FileFailure.storageUnavailable();
        }
    }

    public void discardIncoming(IncomingFile incoming) {
        if (incoming == null || incoming.token() == null) {
            return;
        }
        deleteQuietly(incomingPath(incoming.token()));
    }

    public void discardStored(String storageKey) {
        if (storageKey == null || !STORAGE_KEY.matcher(storageKey).matches()) {
            return;
        }
        deleteQuietly(storedPath(storageKey));
    }

    private void prepareRoot() {
        try {
            if (Files.exists(root, LinkOption.NOFOLLOW_LINKS) && Files.isSymbolicLink(root)) {
                throw FileFailure.storageUnavailable();
            }
            Files.createDirectories(root);
            if (!Files.isDirectory(root, LinkOption.NOFOLLOW_LINKS) || Files.isSymbolicLink(root)) {
                throw FileFailure.storageUnavailable();
            }
            Path tmp = root.resolve("tmp");
            Path objects = root.resolve("objects");
            ensurePrivateDirectory(tmp);
            ensurePrivateDirectory(objects);
            requireContained(root.toRealPath());
        } catch (FileFailure error) {
            throw error;
        } catch (IOException error) {
            throw FileFailure.storageUnavailable();
        }
    }

    private void ensurePrivateDirectory(Path directory) throws IOException {
        if (Files.exists(directory, LinkOption.NOFOLLOW_LINKS)) {
            if (Files.isSymbolicLink(directory) || !Files.isDirectory(directory, LinkOption.NOFOLLOW_LINKS)) {
                throw FileFailure.storageUnavailable();
            }
        } else {
            Files.createDirectory(directory);
        }
        requireContained(directory.toRealPath());
    }

    private Path incomingPath(String token) {
        if (token == null || !INCOMING_TOKEN.matcher(token).matches()) {
            throw FileFailure.storageUnavailable();
        }
        return contained(root.resolve("tmp"), token);
    }

    private Path storedPath(String storageKey) {
        if (storageKey == null || !STORAGE_KEY.matcher(storageKey).matches()) {
            throw FileFailure.storageUnavailable();
        }
        return contained(root.resolve("objects"), storageKey);
    }

    private Path contained(Path directory, String name) {
        Path resolved = directory.resolve(name).normalize();
        if (!resolved.startsWith(directory.normalize()) || !resolved.startsWith(root)) {
            throw FileFailure.storageUnavailable();
        }
        return resolved;
    }

    private void requireContained(Path path) {
        try {
            Path realRoot = root.toRealPath();
            Path real = path.toRealPath();
            if (!real.startsWith(realRoot)) {
                throw FileFailure.storageUnavailable();
            }
        } catch (FileFailure error) {
            throw error;
        } catch (IOException error) {
            throw FileFailure.storageUnavailable();
        }
    }

    private void requireRegularFile(Path path) {
        if (Files.isSymbolicLink(path) || !Files.isRegularFile(path, LinkOption.NOFOLLOW_LINKS)) {
            throw FileFailure.storageUnavailable();
        }
        requireContained(path);
    }

    private static IncomingFile requireIncoming(IncomingFile incoming) {
        if (incoming == null) {
            throw FileFailure.storageUnavailable();
        }
        return incoming;
    }

    private static void deleteQuietly(Path path) {
        try {
            if (path != null && !Files.isSymbolicLink(path)) {
                Files.deleteIfExists(path);
            }
        } catch (IOException ignored) {
            // Compensation is best-effort; unpublished rows stay unavailable.
        }
    }

    private static MessageDigest sha256() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException error) {
            throw FileFailure.storageUnavailable();
        }
    }
}
