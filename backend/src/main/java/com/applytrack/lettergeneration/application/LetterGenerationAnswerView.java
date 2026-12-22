package com.applytrack.lettergeneration.application;

import java.util.List;
import java.util.UUID;

public record LetterGenerationAnswerView(
        UUID questionId,
        int position,
        String prompt,
        Integer limitValue,
        String limitUnit,
        String spacePolicy,
        String text,
        List<String> usedSourceKinds
) {
}
