package com.applytrack.preparation.application;

import java.util.UUID;

public record CaptureInput(UUID requestId, UUID fileId, Long revision) {
    public CaptureInput {
        if (requestId == null || fileId == null || revision == null || revision < 0) {
            throw new PreparationFailure.Invalid();
        }
    }
}
