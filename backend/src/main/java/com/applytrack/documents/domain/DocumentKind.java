package com.applytrack.documents.domain;

public enum DocumentKind {
    RESUME,
    COVER_LETTER;

    public static DocumentKind parse(String value) {
        if (value == null) {
            throw new IllegalArgumentException("Document kind is required");
        }
        try {
            return DocumentKind.valueOf(value);
        } catch (IllegalArgumentException error) {
            throw new IllegalArgumentException("Unsupported document kind");
        }
    }
}
