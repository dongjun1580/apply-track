package com.applytrack.letters.application;

import java.util.UUID;

public record CreateLetterInput(UUID requestId, Long preparationRevision) {
    public CreateLetterInput {
        if (requestId == null || preparationRevision == null || preparationRevision < 0) {
            throw new LetterFailure.Invalid();
        }
    }
}
