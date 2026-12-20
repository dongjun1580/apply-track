package com.applytrack.preparation.application;

import java.util.UUID;

public record QuestionView(
        UUID id,
        int position,
        String prompt,
        Integer limitValue,
        String limitUnit,
        String spacePolicy,
        boolean confirmed
) {
}
