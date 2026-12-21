package com.applytrack.progress.domain;

public enum OverallStatus {
    IN_PROGRESS,
    FINAL_PASSED,
    FINAL_FAILED,
    WITHDRAWN;

    public static OverallStatus parse(String value) {
        if (value == null) {
            throw new IllegalArgumentException("Overall status is required");
        }
        try {
            return OverallStatus.valueOf(value);
        } catch (IllegalArgumentException error) {
            throw new IllegalArgumentException("Unsupported overall status");
        }
    }
}
