package com.applytrack.lettergeneration.adapter.web;

import com.applytrack.lettergeneration.application.LetterGenerationFailure;
import com.applytrack.lettergeneration.domain.LetterGenerationExpectedTarget;
import java.util.List;
import java.util.UUID;
import tools.jackson.annotation.JsonSetter;
import tools.jackson.annotation.Nulls;

public record CreateLetterGenerationRequest(
        UUID requestId,
        Long applicationRevision,
        Long preparationRevision,
        List<LetterGenerationInputRequest> inputs,
        Boolean incompleteSourceAcknowledged,
        Boolean externalTransmissionConfirmed,
        String policyVersion,
        UUID retryOf,
        Boolean possibleDuplicateCostAcknowledged,
        @JsonSetter(nulls = Nulls.FAIL)
        String expectedProviderName,
        @JsonSetter(nulls = Nulls.FAIL)
        String expectedModelName
) {
    public CreateLetterGenerationRequest(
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
        this(
                requestId,
                applicationRevision,
                preparationRevision,
                inputs,
                incompleteSourceAcknowledged,
                externalTransmissionConfirmed,
                policyVersion,
                retryOf,
                possibleDuplicateCostAcknowledged,
                null,
                null
        );
    }

    public CreateLetterGenerationRequest {
        if (!LetterGenerationExpectedTarget.validOrAbsent(expectedProviderName, expectedModelName)) {
            throw new LetterGenerationFailure.Invalid();
        }
    }

    public record LetterGenerationInputRequest(
            String kind,
            UUID documentVersionId,
            UUID extractionId,
            Long reviewRevision
    ) {
    }
}
