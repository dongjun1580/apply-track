package com.applytrack.lettergeneration.application;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record StoredLetterGeneration(
        UUID id,
        UUID applicationId,
        UUID ownerId,
        UUID requestId,
        String creationFingerprint,
        String status,
        long applicationRevision,
        long preparationRevision,
        String policyVersion,
        boolean incompleteSourceAcknowledged,
        boolean externalTransmissionConfirmed,
        boolean possibleDuplicateCostAcknowledged,
        UUID retryOf,
        String providerName,
        String modelName,
        String failureCode,
        List<String> candidateWarnings,
        LetterGenerationPostingView posting,
        List<StoredLetterGenerationInput> inputs,
        List<LetterGenerationQuestionView> questions,
        List<LetterGenerationAnswerView> answers,
        UUID importedLetterId,
        OffsetDateTime createdAt,
        OffsetDateTime startedAt,
        OffsetDateTime dispatchedAt,
        OffsetDateTime completedAt
,
        String reviewedTransmissionText
) {
    public StoredLetterGeneration(
        UUID id,
        UUID applicationId,
        UUID ownerId,
        UUID requestId,
        String creationFingerprint,
        String status,
        long applicationRevision,
        long preparationRevision,
        String policyVersion,
        boolean incompleteSourceAcknowledged,
        boolean externalTransmissionConfirmed,
        boolean possibleDuplicateCostAcknowledged,
        UUID retryOf,
        String providerName,
        String modelName,
        String failureCode,
        List<String> candidateWarnings,
        LetterGenerationPostingView posting,
        List<StoredLetterGenerationInput> inputs,
        List<LetterGenerationQuestionView> questions,
        List<LetterGenerationAnswerView> answers,
        UUID importedLetterId,
        OffsetDateTime createdAt,
        OffsetDateTime startedAt,
        OffsetDateTime dispatchedAt,
        OffsetDateTime completedAt
    ) {
        this(id, applicationId, ownerId, requestId, creationFingerprint, status, applicationRevision, preparationRevision, policyVersion, incompleteSourceAcknowledged, externalTransmissionConfirmed, possibleDuplicateCostAcknowledged, retryOf, providerName, modelName, failureCode, candidateWarnings, posting, inputs, questions, answers, importedLetterId, createdAt, startedAt, dispatchedAt, completedAt, null);
    }

}
