package com.applytrack.planning.domain;

import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.OffsetDateTime;
import java.util.HexFormat;
import java.util.UUID;

public final class PlanningFingerprints {
    private PlanningFingerprints() {
    }

    public static String schedule(
            UUID stageId,
            String title,
            OffsetDateTime startsAt,
            String timeZone,
            String location,
            String joinUrl,
            String materials,
            String notes,
            String status
    ) {
        return sha256(
                stageId == null ? "" : stageId.toString(),
                title,
                startsAt.toString(),
                timeZone,
                location,
                joinUrl,
                materials,
                notes,
                status
        );
    }

    public static String task(String title, String linkUrl, String notes, String status) {
        return sha256(title, linkUrl, notes, status);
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
            throw new IllegalStateException("Unable to fingerprint planning request", error);
        }
    }
}
