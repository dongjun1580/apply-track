package com.applytrack.lettergeneration.application;

import com.applytrack.lettergeneration.domain.LetterGenerationLimits;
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
        Boolean possibleDuplicateCostAcknowledged
) {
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
        if (!LetterGenerationLimits.POLICY_VERSION.equals(policyVersion)) {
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
    }
}
