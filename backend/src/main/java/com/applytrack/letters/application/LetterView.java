package com.applytrack.letters.application;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record LetterView(
        UUID id,
        UUID applicationId,
        String origin,
        String status,
        OffsetDateTime confirmedAt,
        UUID parentLetterId,
        long revision,
        long preparationRevision,
        LetterPostingView posting,
        List<LetterInputView> inputs,
        List<LetterAnswerView> answers,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
}
