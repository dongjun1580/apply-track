package com.applytrack.progress.domain;

public final class StageTitle {
    private StageTitle() {
    }

    public static String normalize(String title) {
        if (title == null) {
            throw new IllegalArgumentException("Title is required");
        }
        String normalized = title.strip();
        if (normalized.isEmpty() || normalized.length() > ProgressLimits.MAX_TITLE_LENGTH) {
            throw new IllegalArgumentException("Title must be 1 to 200 characters");
        }
        return normalized;
    }
}
