package com.applytrack.letters.application;

import java.util.UUID;

public record ForkLetterInput(UUID requestId) {
    public ForkLetterInput {
        if (requestId == null) {
            throw new LetterFailure.Invalid();
        }
    }
}
