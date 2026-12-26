package com.applytrack.lettergeneration.application;

import java.util.List;

public record LetterGenerationCandidateView(
        List<String> warnings,
        List<LetterGenerationCandidateAnswerView> answers
) {
}
