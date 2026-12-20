package com.applytrack.preparation.application;

import com.applytrack.preparation.domain.QuestionLimit;
import com.applytrack.preparation.domain.QuestionPrompt;
import com.applytrack.preparation.domain.SpacePolicy;
import java.util.UUID;

public record QuestionInput(
        UUID id,
        String prompt,
        Integer limitValue,
        String limitUnit,
        String spacePolicy,
        Boolean confirmed
) {
    public QuestionInput {
        if (id == null || confirmed == null) {
            throw new PreparationFailure.Invalid();
        }
        try {
            prompt = QuestionPrompt.normalize(prompt);
            var limit = QuestionLimit.of(limitValue, limitUnit);
            limitValue = limit.value();
            limitUnit = limit.unit().name();
            spacePolicy = SpacePolicy.parse(spacePolicy).name();
        } catch (IllegalArgumentException error) {
            throw new PreparationFailure.Invalid();
        }
    }
}
