package com.applytrack.lettergeneration.domain;

import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Comparator;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;

public final class LetterGenerationFingerprints {
    private LetterGenerationFingerprints() {
    }

    public static String creation(
            UUID applicationId,
            long applicationRevision,
            long preparationRevision,
            List<InputFingerprint> inputs,
            boolean incompleteSourceAcknowledged,
            boolean externalTransmissionConfirmed,
            String policyVersion,
            UUID retryOf,
            boolean possibleDuplicateCostAcknowledged
    ) {
        List<InputFingerprint> ordered = inputs.stream()
                .sorted(Comparator.comparing(InputFingerprint::kind))
                .toList();
        StringBuilder packed = new StringBuilder();
        packed.append(applicationId).append('|')
                .append(applicationRevision).append('|')
                .append(preparationRevision).append('|')
                .append(incompleteSourceAcknowledged).append('|')
                .append(externalTransmissionConfirmed).append('|')
                .append(policyVersion == null ? "" : policyVersion).append('|')
                .append(retryOf == null ? "" : retryOf).append('|')
                .append(possibleDuplicateCostAcknowledged);
        for (InputFingerprint input : ordered) {
            packed.append('|').append(input.kind())
                    .append(':').append(input.documentVersionId())
                    .append(':').append(input.extractionId())
                    .append(':').append(input.reviewRevision());
        }
        return sha256(packed.toString());
    }

    public static String reviewed(String original, String text, Boolean confirmed) {
        return sha256(original + "|reviewed|" + confirmed + "|" + (text == null ? -1 : text.length()) + ":" + text);
    }

    public static String importCommand(UUID jobId, UUID requestId) {
        return sha256((jobId == null ? "" : jobId.toString()) + "|" + (requestId == null ? "" : requestId));
    }

    private static String sha256(String value) {
        try {
            var bytes = new ByteArrayOutputStream();
            var out = new DataOutputStream(bytes);
            byte[] utf8 = value.getBytes(StandardCharsets.UTF_8);
            out.writeInt(utf8.length);
            out.write(utf8);
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(bytes.toByteArray()));
        } catch (IOException | NoSuchAlgorithmException error) {
            throw new IllegalStateException("Unable to fingerprint letter generation request", error);
        }
    }

    public record InputFingerprint(String kind, UUID documentVersionId, UUID extractionId, long reviewRevision) {
    }
}
