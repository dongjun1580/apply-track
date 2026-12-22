package com.applytrack.lettergeneration.application;

import java.util.UUID;

public record ImportLetterGenerationInput(UUID requestId) {
    public ImportLetterGenerationInput {
        if (requestId == null) {
            throw new LetterGenerationFailure.Invalid();
        }
    }
}
