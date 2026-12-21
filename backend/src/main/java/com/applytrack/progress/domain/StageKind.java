package com.applytrack.progress.domain;

public enum StageKind {
    RECEIPT,
    DOCUMENT,
    TEST,
    INTERVIEW,
    OTHER;

    public static StageKind parse(String value) {
        if (value == null) {
            throw new IllegalArgumentException("Stage kind is required");
        }
        try {
            return StageKind.valueOf(value);
        } catch (IllegalArgumentException error) {
            throw new IllegalArgumentException("Unsupported stage kind");
        }
    }
}
