package com.applytrack.documents.domain;

import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.UUID;

public final class DocumentFingerprints {
    private DocumentFingerprints() {
    }

    public static String creation(DocumentKind kind, String normalizedTitle, UUID initialFileId) {
        return sha256(kind.name(), normalizedTitle, initialFileId.toString());
    }

    public static String submitted(
            UUID applicationId,
            DocumentKind kind,
            UUID documentVersionId,
            UUID fileId
    ) {
        return submitted(applicationId, kind, documentVersionId, fileId, null);
    }

    public static String submitted(
            UUID applicationId,
            DocumentKind kind,
            UUID documentVersionId,
            UUID fileId,
            UUID letterVersionId
    ) {
        int sources = (documentVersionId == null ? 0 : 1)
                + (fileId == null ? 0 : 1)
                + (letterVersionId == null ? 0 : 1);
        if (sources != 1) {
            throw new IllegalArgumentException("Exactly one submitted source is required");
        }
        if (documentVersionId != null) {
            return sha256(applicationId.toString(), kind.name(), "VERSION", documentVersionId.toString());
        }
        if (fileId != null) {
            return sha256(applicationId.toString(), kind.name(), "FILE", fileId.toString());
        }
        return sha256(applicationId.toString(), kind.name(), "LETTER", letterVersionId.toString());
    }

    private static String sha256(String... values) {
        try {
            var bytes = new ByteArrayOutputStream();
            var out = new DataOutputStream(bytes);
            for (String value : values) {
                byte[] utf8 = value.getBytes(StandardCharsets.UTF_8);
                out.writeInt(utf8.length);
                out.write(utf8);
            }
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes.toByteArray()));
        } catch (IOException | NoSuchAlgorithmException error) {
            throw new IllegalStateException("Unable to fingerprint document request", error);
        }
    }
}
