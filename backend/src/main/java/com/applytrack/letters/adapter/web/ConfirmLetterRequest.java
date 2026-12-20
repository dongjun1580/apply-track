package com.applytrack.letters.adapter.web;

import java.util.List;

public record ConfirmLetterRequest(
        Long revision,
        List<AnswerRequest> answers,
        Boolean reviewed,
        Boolean siteLimitsReviewed
) {
}
