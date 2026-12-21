package com.applytrack.extraction.application;

import java.util.List;
import java.util.UUID;

public record ExtractionPreview(
        UUID extractionId,
        UUID documentVersionId,
        String completeness,
        List<String> warnings,
        List<PreviewItem> items,
        int page,
        int size,
        long totalElements,
        int totalPages
) {
}
