package com.applytrack.planning.domain;

public enum TaskStatus {
    OPEN,
    COMPLETED;

    public static TaskStatus parse(String value) {
        if (value == null) {
            throw new IllegalArgumentException("Task status is required");
        }
        try {
            return TaskStatus.valueOf(value);
        } catch (IllegalArgumentException error) {
            throw new IllegalArgumentException("Unsupported task status");
        }
    }
}
