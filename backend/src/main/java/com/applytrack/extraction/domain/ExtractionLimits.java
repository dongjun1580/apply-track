package com.applytrack.extraction.domain;

import java.time.Duration;

public final class ExtractionLimits {
    public static final String KIND = "DOCUMENT_TEXT";
    public static final String PIPELINE_VERSION = "doc-text-v1";
    public static final String COMPLETENESS_UNVERIFIED = "UNVERIFIED";
    public static final int MAX_PENDING_PER_OWNER = 3;
    public static final int MAX_CLAIMS = 3;
    public static final int MAX_LIST_PAGE_SIZE = 100;
    public static final int DEFAULT_LIST_PAGE_SIZE = 20;
    public static final int MAX_PREVIEW_PAGE_SIZE = 50;
    public static final int DEFAULT_PREVIEW_PAGE_SIZE = 20;
    public static final int PREVIEW_CHUNK_UTF16 = 2000;
    public static final int MAX_REQUEST_BYTES = 1024 * 1024;
    public static final Duration PARSER_BUDGET = Duration.ofSeconds(30);
    public static final Duration LEASE = Duration.ofSeconds(60);
    public static final String PDF_MEDIA = "application/pdf";
    public static final String DOCX_MEDIA =
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

    private ExtractionLimits() {
    }

    public static boolean acceptedMedia(String mediaType) {
        return PDF_MEDIA.equals(mediaType) || DOCX_MEDIA.equals(mediaType);
    }
}
