package com.applytrack.applications.application;

public record ApplicationRestoreInput(Long revision) {
    public ApplicationRestoreInput {
        if (revision == null || revision < 0) {
            throw new IllegalArgumentException("Revision is required");
        }
    }
}
