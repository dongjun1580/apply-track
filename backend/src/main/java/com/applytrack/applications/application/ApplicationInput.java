package com.applytrack.applications.application;

import com.applytrack.applications.domain.Deadline;
import java.util.UUID;

public record ApplicationInput(
        UUID requestId,
        String companyName,
        String postingTitle,
        String sourceUrl,
        String jobDescription,
        String qualifications,
        String memo,
        Deadline deadline
) {
    public ApplicationInput {
        if (requestId == null) {
            throw new IllegalArgumentException("requestId required");
        }
        companyName = ApplicationFields.required(companyName, 200);
        postingTitle = ApplicationFields.required(postingTitle, 300);
        sourceUrl = ApplicationFields.sourceUrl(sourceUrl);
        jobDescription = ApplicationFields.optional(jobDescription, 20000);
        qualifications = ApplicationFields.optional(qualifications, 20000);
        memo = ApplicationFields.optional(memo, 10000);
        deadline = ApplicationFields.deadline(deadline, false);
    }

    public String fingerprint() {
        try {
            var bytes = new java.io.ByteArrayOutputStream();
            var out = new java.io.DataOutputStream(bytes);
            for (String value : new String[] {
                    companyName, postingTitle, sourceUrl, jobDescription, qualifications, memo,
                    deadline.kind().name(),
                    deadline.date() == null ? null : deadline.date().toString(),
                    deadline.closesAt() == null ? null : deadline.closesAt().toString()
            }) {
                if (value == null) {
                    out.writeInt(-1);
                } else {
                    byte[] utf8 = value.getBytes(java.nio.charset.StandardCharsets.UTF_8);
                    out.writeInt(utf8.length);
                    out.write(utf8);
                }
            }
            return java.util.HexFormat.of().formatHex(
                    java.security.MessageDigest.getInstance("SHA-256").digest(bytes.toByteArray()));
        } catch (java.io.IOException | java.security.NoSuchAlgorithmException error) {
            throw new IllegalStateException("Unable to fingerprint registration", error);
        }
    }
}
