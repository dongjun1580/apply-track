package com.applytrack.extraction.domain;

import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.UUID;

public final class ExtractionFingerprints {
    private ExtractionFingerprints() {
    }

    public static String creation(UUID documentVersionId, UUID retryOf) {
        return sha256(
                documentVersionId == null ? "" : documentVersionId.toString(),
                retryOf == null ? "" : retryOf.toString()
        );
    }

    public static String captureCreation(UUID captureId, UUID retryOf) {
        return sha256(
                "QUESTION_CAPTURE",
                captureId == null ? "" : captureId.toString(),
                retryOf == null ? "" : retryOf.toString()
        );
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
            throw new IllegalStateException("Unable to fingerprint extraction request", error);
        }
    }
}
