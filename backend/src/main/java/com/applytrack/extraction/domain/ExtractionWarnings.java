package com.applytrack.extraction.domain;

import java.util.List;

public final class ExtractionWarnings {
    public static final String LAYOUT_UNVERIFIED = "LAYOUT_UNVERIFIED";
    public static final String OCR_NOT_PERFORMED = "OCR_NOT_PERFORMED";
    public static final String OCR_UNVERIFIED = "OCR_UNVERIFIED";
    public static final List<String> SUCCESS = List.of(LAYOUT_UNVERIFIED, OCR_NOT_PERFORMED);
    public static final List<String> CAPTURE_SUCCESS = List.of(OCR_UNVERIFIED, LAYOUT_UNVERIFIED);

    private ExtractionWarnings() {
    }
}
