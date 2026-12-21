package com.applytrack.planning.domain;

public final class PlanningTexts {
    private PlanningTexts() {
    }

    public static String optional(String value, int max) {
        if (value == null) {
            return "";
        }
        String normalized = value.strip();
        if (normalized.length() > max) {
            throw new IllegalArgumentException("Field too long");
        }
        return normalized;
    }
}
