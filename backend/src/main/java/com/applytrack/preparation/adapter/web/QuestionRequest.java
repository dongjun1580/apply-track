package com.applytrack.preparation.adapter.web;

import java.util.UUID;

public record QuestionRequest(
        UUID id,
        String prompt,
        Integer limitValue,
        String limitUnit,
        String spacePolicy,
        Boolean confirmed
) {
}
