package com.applytrack.extraction.application;

import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;

public interface CaptureExtractionStore {
    Optional<CaptureParentSnapshot> findVisibleParent(UUID owner, UUID applicationId);

    Optional<CaptureSourceSnapshot> findCaptureSource(UUID owner, UUID applicationId, UUID captureId);

    Optional<StoredCaptureExtraction> findByOwnerKindRequest(UUID owner, UUID requestId);

    Optional<StoredCaptureExtraction> findOwned(UUID owner, UUID applicationId, UUID extractionId);

    Optional<StoredCaptureExtraction> findOwnedJob(UUID owner, UUID extractionId);

    CaptureExtractionPage listOwnedCapture(UUID owner, UUID applicationId, UUID captureId, int page, int size);

    CaptureHistoryPage listCaptureHistory(UUID owner, UUID applicationId, int page, int size);

    Optional<String> findSucceededText(UUID owner, UUID applicationId, UUID extractionId);

    CreateCaptureExtractionResult insertNew(
            UUID owner,
            UUID applicationId,
            UUID captureId,
            CreateExtractionInput input,
            String fingerprint,
            String engine,
            OffsetDateTime now
    );

    boolean parentTrashed(UUID applicationId, UUID ownerId);
}
