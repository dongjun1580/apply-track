package com.applytrack.planning.domain;

import java.time.OffsetDateTime;

public final class CompletionTimes {
    private CompletionTimes() {
    }

    public static OffsetDateTime next(
            String previousStatus,
            OffsetDateTime previousCompletedAt,
            String newStatus,
            OffsetDateTime now
    ) {
        if ("COMPLETED".equals(newStatus)) {
            if ("COMPLETED".equals(previousStatus)) {
                return previousCompletedAt;
            }
            return now;
        }
        return null;
    }
}
