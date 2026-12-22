package com.applytrack.extraction.application;

import java.util.UUID;

public interface CaptureExtractionOperations {
    CreateCaptureExtractionResult request(
            UUID owner,
            UUID applicationId,
            UUID captureId,
            CreateExtractionInput input
    );

    CaptureExtractionPage list(UUID owner, UUID applicationId, UUID captureId, int page, int size);

    CaptureHistoryPage history(UUID owner, UUID applicationId, int page, int size);

    CaptureExtractionView get(UUID owner, UUID applicationId, UUID extractionId);

    CaptureExtractionPreview preview(UUID owner, UUID applicationId, UUID extractionId, int page, int size);
}
