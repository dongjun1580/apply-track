package com.applytrack.lettergeneration.application;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface LetterGenerationStore {
    void requireVisibleApplication(UUID owner, UUID applicationId);

    Optional<StoredLetterGeneration> findByOwnerRequest(UUID owner, UUID requestId);

    Optional<StoredLetterGeneration> findOwned(UUID owner, UUID applicationId, UUID jobId);

    LetterGenerationPage<LetterGenerationSummary> listOwned(UUID owner, UUID applicationId, int page, int size);

    InsertedGeneration insertNew(
            UUID owner,
            UUID applicationId,
            CreateLetterGenerationInput input,
            String fingerprint,
            String providerName,
            String modelName,
            OffsetDateTime now
    );

    Optional<ClaimedGenerationJob> claimNext(OffsetDateTime now);

    Optional<GenerationPrompt> loadPrompt(ClaimedGenerationJob job);

    boolean parentEligible(ClaimedGenerationJob job);

    DispatchMark markDispatched(ClaimedGenerationJob job, OffsetDateTime now);

    boolean completeSuccess(
            ClaimedGenerationJob job,
            List<LetterGenerationAnswerView> answers,
            List<String> warnings,
            OffsetDateTime now
    );

    boolean completeFailure(ClaimedGenerationJob job, String failureCode, OffsetDateTime now);

    boolean completeUnknown(ClaimedGenerationJob job, OffsetDateTime now);

    ImportedGeneration importCandidate(
            UUID owner,
            UUID applicationId,
            UUID jobId,
            UUID requestId,
            OffsetDateTime now
    );

    record ImportedGeneration(com.applytrack.letters.application.StoredLetter letter, boolean created) {}

    record InsertedGeneration(StoredLetterGeneration stored, boolean created) {
    }

    enum DispatchMark {
        DISPATCHED,
        INELIGIBLE,
        LOST
    }
}
