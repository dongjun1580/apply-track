package com.applytrack.lettergeneration.application;

import java.util.UUID;

public record LetterGenerationQuestionView(
        UUID questionId,
        int position,
        String prompt,
        Integer limitValue,
        String limitUnit,
        String spacePolicy
) {
}
