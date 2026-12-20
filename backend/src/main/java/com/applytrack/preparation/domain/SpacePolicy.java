package com.applytrack.preparation.domain;

public enum SpacePolicy {
    INCLUDED,
    EXCLUDED,
    UNKNOWN;

    public static SpacePolicy parse(String value) {
        if (value == null) {
            throw new IllegalArgumentException("spacePolicy is required");
        }
        try {
            return SpacePolicy.valueOf(value);
        } catch (IllegalArgumentException error) {
            throw new IllegalArgumentException("Unsupported spacePolicy");
        }
    }
}
