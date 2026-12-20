package com.applytrack.preparation.domain;

public enum LimitUnit {
    CHARACTERS,
    BYTES,
    UNKNOWN;

    public static LimitUnit parse(String value) {
        if (value == null) {
            throw new IllegalArgumentException("limitUnit is required");
        }
        try {
            return LimitUnit.valueOf(value);
        } catch (IllegalArgumentException error) {
            throw new IllegalArgumentException("Unsupported limitUnit");
        }
    }
}
