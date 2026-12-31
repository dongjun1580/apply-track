package com.applytrack.applications.application;

import java.util.Set;

public record ApplicationListQuery(
        int page,
        int size,
        String submissionStatus,
        String sort,
        String deadline,
        String q
) {
    private static final Set<String> STATUSES = Set.of("ALL", "PREPARING", "SUBMITTED");
    private static final Set<String> SORTS = Set.of("NEWEST", "DEADLINE");
    private static final Set<String> DEADLINES = Set.of("ALL", "TODAY", "SOON", "CLOSED", "OPEN", "UNKNOWN");

    public ApplicationListQuery(int page, int size, String submissionStatus, String sort, String deadline) {
        this(page, size, submissionStatus, sort, deadline, null);
    }

    public ApplicationListQuery {
        if (page < 0 || size < 1 || size > 100) {
            throw new IllegalArgumentException("Invalid page or size");
        }
        submissionStatus = allowedOrDefault(submissionStatus, "ALL", STATUSES);
        sort = allowedOrDefault(sort, "NEWEST", SORTS);
        deadline = allowedOrDefault(deadline, "ALL", DEADLINES);
        if (q != null) {
            q = searchTerm(q);
        }
    }

    private static String searchTerm(String raw) {
        if (raw.chars().anyMatch(ch -> ch < 32 || ch == 127)) {
            throw new IllegalArgumentException("Invalid search term");
        }
        // Match browser trim() on Unicode separators and BOM after rejecting controls.
        int start = 0;
        int end = raw.length();
        while (start < end && isSeparator(raw.charAt(start))) start++;
        while (end > start && isSeparator(raw.charAt(end - 1))) end--;
        if (start == end || raw.codePointCount(start, end) > 100) {
            throw new IllegalArgumentException("Invalid search term");
        }
        return raw.substring(start, end);
    }

    private static boolean isSeparator(char ch) {
        return Character.isSpaceChar(ch) || ch == '\uFEFF';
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
