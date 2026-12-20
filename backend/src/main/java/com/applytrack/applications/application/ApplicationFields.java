package com.applytrack.applications.application;

import com.applytrack.applications.domain.Deadline;
import java.net.URI;
import java.time.ZoneOffset;

final class ApplicationFields {
    private ApplicationFields() {
    }

    static String required(String value, int max) {
        String normalized = optional(value, max);
        if (normalized == null) {
            throw new IllegalArgumentException("Required field");
        }
        return normalized;
    }

    static String optional(String value, int max) {
        if (value == null) {
            return null;
        }
        String normalized = value.strip();
        if (normalized.length() > max) {
            throw new IllegalArgumentException("Field too long");
        }
        return normalized.isEmpty() ? null : normalized;
    }

    static String sourceUrl(String value) {
        String normalized = optional(value, 4096);
        if (normalized == null) {
            return null;
        }
        var uri = URI.create(normalized);
        if (uri.getHost() == null || uri.getUserInfo() != null
                || !("https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme()))) {
            throw new IllegalArgumentException("Invalid source URL");
        }
        return normalized;
    }

    static Deadline deadline(Deadline deadline, boolean required) {
        if (deadline == null) {
            if (required) {
                throw new IllegalArgumentException("Deadline is required");
            }
            return Deadline.unknown();
        }
        if (deadline.closesAt() != null) {
            return Deadline.atTime(deadline.closesAt()
                    .withOffsetSameInstant(ZoneOffset.UTC)
                    .withNano(deadline.closesAt().getNano() / 1000 * 1000));
        }
        return deadline;
    }
}
