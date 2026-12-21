package com.applytrack.progress.domain;

public enum StageResult {
    UNKNOWN,
    PASSED,
    FAILED;

    public static StageResult parse(String value) {
        if (value == null) {
            throw new IllegalArgumentException("Stage result is required");
        }
        try {
            return StageResult.valueOf(value);
        } catch (IllegalArgumentException error) {
            throw new IllegalArgumentException("Unsupported stage result");
        }
    }
}
