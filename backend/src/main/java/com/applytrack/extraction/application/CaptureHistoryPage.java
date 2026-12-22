package com.applytrack.extraction.application;

import java.util.List;

public record CaptureHistoryPage(
        List<CaptureHistoryItem> items,
        int page,
        int size,
        long totalElements,
        int totalPages
) {
}
