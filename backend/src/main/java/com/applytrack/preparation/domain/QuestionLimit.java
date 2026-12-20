package com.applytrack.preparation.domain;

public record QuestionLimit(Integer value, LimitUnit unit) {
    public static final int MIN_VALUE = 1;
    public static final int MAX_VALUE = 100_000;

    public QuestionLimit {
        if (unit == null) {
            throw new IllegalArgumentException("limitUnit is required");
        }
        if (value == null) {
            if (unit != LimitUnit.UNKNOWN) {
                throw new IllegalArgumentException("Unknown limits must use UNKNOWN");
            }
        } else if (value < MIN_VALUE || value > MAX_VALUE || unit == LimitUnit.UNKNOWN) {
            throw new IllegalArgumentException("Known limits need a value and CHARACTERS or BYTES");
        }
    }

    public static QuestionLimit of(Integer value, String unit) {
        return new QuestionLimit(value, LimitUnit.parse(unit));
    }
}
