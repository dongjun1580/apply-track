package com.applytrack.preparationsources.domain;

public enum SourceKind {
    RESUME,
    COVER_LETTER;

    public static SourceKind parse(String value) {
        if (value == null) {
            throw new IllegalArgumentException("Source kind is required");
        }
        try {
            return SourceKind.valueOf(value);
        } catch (IllegalArgumentException error) {
            throw new IllegalArgumentException("Unsupported source kind");
        }
    }
}
