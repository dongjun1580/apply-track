package com.applytrack.letters.application;

import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

public record SaveAnswersInput(Long revision, List<AnswerInput> answers) {
    public SaveAnswersInput {
        if (revision == null || revision < 0 || answers == null) {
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
