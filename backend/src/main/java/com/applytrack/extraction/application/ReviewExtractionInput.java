package com.applytrack.extraction.application;

public record ReviewExtractionInput(Long revision, Boolean reviewed) {
    public ReviewExtractionInput {
        if (revision == null || revision < 0 || !Boolean.TRUE.equals(reviewed)) {
            throw new ExtractionFailure.Invalid();
        }
    }
}
