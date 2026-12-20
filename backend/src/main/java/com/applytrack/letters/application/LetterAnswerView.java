package com.applytrack.letters.application;

import java.util.UUID;

public record LetterAnswerView(
        UUID questionId,
        int position,
        String prompt,
        Integer limitValue,
        String limitUnit,
        String spacePolicy,
        String text
) {
}
