package com.applytrack.lettergeneration.application;

import java.util.List;
import java.util.UUID;

public record LetterGenerationCandidateAnswerView(
        UUID questionId,
        String text,
        List<String> usedSourceKinds
) {
}
