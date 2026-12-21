package com.applytrack.extraction.application;

import java.util.List;

public record CaptureExtractionPage(
        List<CaptureExtractionView> items,
        int page,
        int size,
        long totalElements,
        int totalPages
) {
}
