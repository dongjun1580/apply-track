package com.applytrack.planning.domain;

import java.net.URI;

public final class PlanningUrl {
    private PlanningUrl() {
    }

    public static String normalize(String value) {
        String normalized = PlanningTexts.optional(value, PlanningLimits.MAX_DETAIL_LENGTH);
        if (normalized.isEmpty()) {
            return "";
        }
        URI uri;
        try {
            uri = URI.create(normalized);
        } catch (IllegalArgumentException error) {
            throw new IllegalArgumentException("Invalid URL");
        }
        if (uri.getHost() == null || uri.getUserInfo() != null
                || !("https".equalsIgnoreCase(uri.getScheme()) || "http".equalsIgnoreCase(uri.getScheme()))) {
            throw new IllegalArgumentException("Invalid URL");
        }
        return normalized;
    }
}
