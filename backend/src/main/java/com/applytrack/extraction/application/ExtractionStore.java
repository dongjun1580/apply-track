package com.applytrack.extraction.application;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ExtractionStore {
    Optional<SourceSnapshot> findOwnedReadySource(UUID owner, UUID documentVersionId);

    Optional<StoredExtraction> findByOwnerKindRequest(UUID owner, String kind, UUID requestId);

    Optional<StoredExtraction> findOwned(UUID owner, UUID extractionId);

    ExtractionPage listOwnedVersion(UUID owner, UUID documentVersionId, int page, int size);

    Optional<String> findSucceededText(UUID owner, UUID extractionId);

    CreateExtractionResult insertNew(
            UUID owner,
            UUID documentVersionId,
            CreateExtractionInput input,
            String fingerprint,
            String engine,
            OffsetDateTime now
    );

    Optional<ClaimedJob> claimNext(OffsetDateTime now);

    boolean completeSuccess(
            ClaimedJob job,
            String text,
            int charCount,
            Integer pageCount,
            List<String> warnings,
            OffsetDateTime now
    );

    boolean completeFailure(ClaimedJob job, String failureCode, OffsetDateTime now);

    Optional<StoredExtraction> findById(UUID extractionId);

    StoredExtraction review(UUID owner, UUID extractionId, long revision, OffsetDateTime now);
}
