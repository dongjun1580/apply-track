package com.applytrack.documents.domain;

public final class DocumentTitle {
    public static final int MAX_LENGTH = 200;

    private DocumentTitle() {
    }

    public static String normalize(String title) {
        if (title == null) {
            throw new IllegalArgumentException("Title is required");
        }
        String normalized = title.strip();
        if (normalized.isEmpty() || normalized.length() > MAX_LENGTH) {
            throw new IllegalArgumentException("Title must be 1 to 200 characters");
        }
        return normalized;
    }

    public static String fromOriginalName(String originalName) {
        if (originalName == null) {
            throw new IllegalArgumentException("Original file name is required");
        }
        String normalized = originalName.strip();
        if (normalized.isEmpty()) {
            throw new IllegalArgumentException("Original file name is required");
        }
        if (normalized.length() > MAX_LENGTH) {
            return normalized.substring(0, MAX_LENGTH);
        }
        return normalized;
    }
}
