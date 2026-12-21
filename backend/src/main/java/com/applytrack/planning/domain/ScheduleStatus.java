package com.applytrack.planning.domain;

public enum ScheduleStatus {
    PLANNED,
    COMPLETED,
    CANCELLED;

    public static ScheduleStatus parse(String value) {
        if (value == null) {
            throw new IllegalArgumentException("Schedule status is required");
        }
        try {
            return ScheduleStatus.valueOf(value);
        } catch (IllegalArgumentException error) {
            throw new IllegalArgumentException("Unsupported schedule status");
        }
    }
}
