package com.applytrack.extraction.application;

import java.util.UUID;

public record CreateExtractionInput(UUID requestId, UUID retryOf) {
    public CreateExtractionInput {
        if (requestId == null) {
            throw new ExtractionFailure.Invalid();
        }
    }
}
