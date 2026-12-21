package com.applytrack.extraction.application;

import java.util.UUID;

public interface ExtractionOperations {
    CreateExtractionResult request(UUID owner, UUID documentVersionId, CreateExtractionInput input);

    ExtractionPage list(UUID owner, UUID documentVersionId, int page, int size);

    ExtractionView get(UUID owner, UUID extractionId);

    ExtractionPreview preview(UUID owner, UUID extractionId, int page, int size);

    ExtractionView review(UUID owner, UUID extractionId, ReviewExtractionInput input);
}
