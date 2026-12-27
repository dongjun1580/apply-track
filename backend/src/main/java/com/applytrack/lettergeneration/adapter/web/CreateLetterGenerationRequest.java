package com.applytrack.lettergeneration.adapter.web;

import com.applytrack.lettergeneration.application.LetterGenerationFailure;
import com.applytrack.lettergeneration.domain.LetterGenerationExpectedTarget;
import java.util.List;
import java.util.UUID;
import tools.jackson.databind.JsonNode;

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
        JsonNode expectedProviderName,
        JsonNode expectedModelName
,
        com.applytrack.lettergeneration.application.ReviewedGenerationTransmission reviewedTransmission
) {
    public CreateLetterGenerationRequest(UUID requestId,
        Long applicationRevision,
        Long preparationRevision,
        List<LetterGenerationInputRequest> inputs,
        Boolean incompleteSourceAcknowledged,
        Boolean externalTransmissionConfirmed,
        String policyVersion,
        UUID retryOf,
        Boolean possibleDuplicateCostAcknowledged,
        JsonNode expectedProviderName,
        JsonNode expectedModelName) { this(requestId, applicationRevision, preparationRevision, inputs, incompleteSourceAcknowledged, externalTransmissionConfirmed, policyVersion, retryOf, possibleDuplicateCostAcknowledged, expectedProviderName, expectedModelName, null); }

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
        if (!LetterGenerationExpectedTarget.validOrAbsent(optionalName(expectedProviderName), optionalName(expectedModelName))) {
            throw new LetterGenerationFailure.Invalid();
        }
    }

    public String expectedProviderNameValue() {
        return optionalName(expectedProviderName);
    }

    public String expectedModelNameValue() {
        return optionalName(expectedModelName);
    }

    private static String optionalName(JsonNode value) {
        if (value == null || value.isMissingNode()) return null;
        if (!value.isString()) throw new LetterGenerationFailure.Invalid();
        return value.stringValue();
    }

    public record LetterGenerationInputRequest(
            String kind,
            UUID documentVersionId,
            UUID extractionId,
            Long reviewRevision
    ) {
    }
}
