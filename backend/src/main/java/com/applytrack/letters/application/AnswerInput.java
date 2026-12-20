package com.applytrack.letters.application;

import com.applytrack.letters.domain.LetterAnswerText;
import java.util.UUID;

public record AnswerInput(UUID questionId, String text) {
    public AnswerInput {
        if (questionId == null) {
            throw new LetterFailure.Invalid();
        }
        try {
            text = LetterAnswerText.normalize(text);
        } catch (IllegalArgumentException error) {
            throw new LetterFailure.Invalid();
        }
    }
}
