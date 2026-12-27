package com.applytrack.lettergeneration.application;

import com.applytrack.lettergeneration.domain.LetterGenerationExpectedTarget;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

public record CreateLetterGenerationInput(
        UUID requestId,
        Long applicationRevision,
        Long preparationRevision,
        List<LetterGenerationInputRef> inputs,
        Boolean incompleteSourceAcknowledged,
        Boolean externalTransmissionConfirmed,
        String policyVersion,
        UUID retryOf,
        Boolean possibleDuplicateCostAcknowledged,
        String expectedProviderName,
        String expectedModelName
,
        ReviewedGenerationTransmission reviewedTransmission
) {
    public CreateLetterGenerationInput(
        UUID requestId,
        Long applicationRevision,
        Long preparationRevision,
        List<LetterGenerationInputRef> inputs,
        Boolean incompleteSourceAcknowledged,
        Boolean externalTransmissionConfirmed,
        String policyVersion,
        UUID retryOf,
        Boolean possibleDuplicateCostAcknowledged,
        String expectedProviderName,
        String expectedModelName
    ) {
        this(requestId, applicationRevision, preparationRevision, inputs, incompleteSourceAcknowledged, externalTransmissionConfirmed, policyVersion, retryOf, possibleDuplicateCostAcknowledged, expectedProviderName, expectedModelName, null);
    }

    public CreateLetterGenerationInput(
            UUID requestId,
            Long applicationRevision,
            Long preparationRevision,
            List<LetterGenerationInputRef> inputs,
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

    public CreateLetterGenerationInput {
        if (requestId == null
                || applicationRevision == null
                || applicationRevision < 0
                || preparationRevision == null
                || preparationRevision < 0
                || inputs == null
                || incompleteSourceAcknowledged == null
                || externalTransmissionConfirmed == null
                || policyVersion == null
                || possibleDuplicateCostAcknowledged == null) {
            throw new LetterGenerationFailure.Invalid();
        }
        if (!Boolean.TRUE.equals(incompleteSourceAcknowledged)
                || !Boolean.TRUE.equals(externalTransmissionConfirmed)) {
            throw new LetterGenerationFailure.ConsentRequired();
        }
        if (!validPolicyVersion(policyVersion)) {
            throw new LetterGenerationFailure.Invalid();
        }
        Set<String> kinds = new HashSet<>();
        for (LetterGenerationInputRef input : inputs) {
            if (input == null
                    || input.kind() == null
                    || input.documentVersionId() == null
                    || input.extractionId() == null
                    || input.reviewRevision() == null
                    || input.reviewRevision() < 1
                    || (!"RESUME".equals(input.kind()) && !"COVER_LETTER".equals(input.kind()))
                    || !kinds.add(input.kind())) {
                throw new LetterGenerationFailure.Invalid();
            }
        }
        if (!LetterGenerationExpectedTarget.validOrAbsent(expectedProviderName, expectedModelName)) {
            throw new LetterGenerationFailure.Invalid();
        }
    }

    public boolean hasExpectedTarget() {
        return LetterGenerationExpectedTarget.pairedPresent(expectedProviderName, expectedModelName);
    }

    static boolean validPolicyVersion(String policyVersion) {
        if (policyVersion == null || policyVersion.isEmpty() || policyVersion.length() > 32
                || !policyVersion.equals(policyVersion.trim())) {
            return false;
        }
        for (int index = 0; index < policyVersion.length(); index++) {
            if (Character.isISOControl(policyVersion.charAt(index))) {
                return false;
            }
        }
        return true;
    }

    public void requireReplayTarget(StoredLetterGeneration stored) {
        if (!hasExpectedTarget()) {
            return;
        }
        if (!expectedProviderName.equals(stored.providerName())
                || !expectedModelName.equals(stored.modelName())) {
            throw new LetterGenerationFailure.RequestConflict();
        }
    }
}
