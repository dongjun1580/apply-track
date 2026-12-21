package com.applytrack.extraction.application;

import java.util.List;

public record ExtractionPage(List<ExtractionView> items, int page, int size, long totalElements, int totalPages) {
}
