package com.applytrack.extraction.domain;

import java.util.Set;

public final class ExtractionFailureCodes {
    public static final String FILE_UNAVAILABLE = "FILE_UNAVAILABLE";
    public static final String SOURCE_UNAVAILABLE = "SOURCE_UNAVAILABLE";
    public static final String WORKER_INTERRUPTED = "WORKER_INTERRUPTED";
    public static final String INTERNAL_ERROR = "INTERNAL_ERROR";

    private static final Set<String> PARSER = Set.of(
            "PDF_PROTECTED",
            "NO_EXTRACTABLE_TEXT",
            "LIMIT_EXCEEDED",
            "PARSE_FAILED",
            "TIMEOUT",
            "UNSUPPORTED_MEDIA"
    );
    private static final Set<String> ALL = Set.of(
            "PDF_PROTECTED",
            "NO_EXTRACTABLE_TEXT",
            "LIMIT_EXCEEDED",
            "PARSE_FAILED",
            "TIMEOUT",
            "UNSUPPORTED_MEDIA",
            FILE_UNAVAILABLE,
            SOURCE_UNAVAILABLE,
            WORKER_INTERRUPTED,
            INTERNAL_ERROR
    );

    private ExtractionFailureCodes() {
    }

    public static boolean parser(String code) {
        return PARSER.contains(code);
    }

    public static String safe(String code) {
        return ALL.contains(code) ? code : INTERNAL_ERROR;
    }
}
