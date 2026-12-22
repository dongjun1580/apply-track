package com.applytrack.lettergeneration.application;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record LetterGenerationView(
        UUID id,
        UUID applicationId,
        String status,
        long applicationRevision,
        long preparationRevision,
        String policyVersion,
        UUID retryOf,
        String providerName,
        String modelName,
        String failureCode,
        LetterGenerationPostingView posting,
        List<LetterGenerationInputView> inputs,
        List<LetterGenerationQuestionView> questions,
        LetterGenerationCandidateView candidate,
        UUID importedLetterId,
        OffsetDateTime createdAt,
        OffsetDateTime startedAt,
        OffsetDateTime completedAt
) {
}
