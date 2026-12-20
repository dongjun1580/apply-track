package com.applytrack.preparation.application;

import java.util.UUID;

public record StoredQuestion(
        UUID id,
        UUID applicationId,
        int position,
        String prompt,
        Integer limitValue,
        String limitUnit,
        String spacePolicy,
        boolean confirmed
) {
}
