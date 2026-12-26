package com.applytrack.lettergeneration.adapter.web;

import java.util.List;
import java.util.UUID;

public record CreateLetterGenerationRequest(
        UUID requestId,
        Long applicationRevision,
        Long preparationRevision,
        List<LetterGenerationInputRequest> inputs,
        Boolean incompleteSourceAcknowledged,
        Boolean externalTransmissionConfirmed,
        String policyVersion,
        UUID retryOf,
        Boolean possibleDuplicateCostAcknowledged
) {
    public record LetterGenerationInputRequest(
            String kind,
            UUID documentVersionId,
            UUID extractionId,
            Long reviewRevision
    ) {
    }
}
