package com.applytrack.preparation.application;

import com.applytrack.preparation.domain.PreparationLimits;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;

public record ReplaceQuestionsInput(Long revision, List<QuestionInput> questions) {
    public ReplaceQuestionsInput {
        if (revision == null || revision < 0 || questions == null) {
            throw new PreparationFailure.Invalid();
        }
        if (questions.size() > PreparationLimits.MAX_QUESTIONS) {
            throw new PreparationFailure.Invalid();
        }
        var ids = new HashSet<UUID>();
        for (QuestionInput question : questions) {
            if (question == null || !ids.add(question.id())) {
                throw new PreparationFailure.Invalid();
            }
        }
        questions = List.copyOf(questions);
    }
}
