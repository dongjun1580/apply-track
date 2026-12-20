package com.applytrack.letters.application;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

public record ConfirmLetterInput(
        Long revision,
        List<AnswerInput> answers,
        Boolean reviewed,
        Boolean siteLimitsReviewed
) {
    public ConfirmLetterInput {
        if (revision == null || revision < 0 || answers == null
                || !Boolean.TRUE.equals(reviewed)
                || !Boolean.TRUE.equals(siteLimitsReviewed)) {
            throw new LetterFailure.Invalid();
        }
        Set<UUID> seen = new HashSet<>();
        for (AnswerInput answer : answers) {
            if (answer == null || !seen.add(answer.questionId())) {
                throw new LetterFailure.Invalid();
            }
        }
        answers = List.copyOf(answers);
    }
}
