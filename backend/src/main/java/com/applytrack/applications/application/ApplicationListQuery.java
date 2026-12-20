package com.applytrack.applications.application;

import java.util.Set;

public record ApplicationListQuery(
        int page,
        int size,
        String submissionStatus,
        String sort,
        String deadline
) {
    private static final Set<String> STATUSES = Set.of("ALL", "PREPARING", "SUBMITTED");
    private static final Set<String> SORTS = Set.of("NEWEST", "DEADLINE");
    private static final Set<String> DEADLINES = Set.of("ALL", "TODAY", "SOON", "CLOSED", "OPEN", "UNKNOWN");

    public ApplicationListQuery {
        if (page < 0 || size < 1 || size > 100) {
            throw new IllegalArgumentException("Invalid page or size");
        }
        submissionStatus = allowedOrDefault(submissionStatus, "ALL", STATUSES);
        sort = allowedOrDefault(sort, "NEWEST", SORTS);
        deadline = allowedOrDefault(deadline, "ALL", DEADLINES);
    }

    private static String allowedOrDefault(String value, String fallback, Set<String> allowed) {
        if (value == null) {
            return fallback;
        }
        if (value.isBlank() || !allowed.contains(value)) {
            throw new IllegalArgumentException("Invalid list query");
        }
        return value;
    }
}
