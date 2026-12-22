package com.applytrack.letters.application;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record StoredLetter(
        UUID id,
        UUID applicationId,
        UUID ownerId,
        String origin,
        String status,
        OffsetDateTime confirmedAt,
        UUID parentLetterId,
        long revision,
        long preparationRevision,
        LetterPostingView posting,
        List<StoredLetterInput> inputs,
        List<LetterAnswerView> answers,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt,
        UUID generationJobId
) {
}
