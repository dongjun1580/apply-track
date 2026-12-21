package com.applytrack.extraction.application.parser;

import java.util.Set;

public final class ParserFailure extends RuntimeException {
    private static final Set<String> CODES = Set.of("PDF_PROTECTED", "NO_EXTRACTABLE_TEXT", "LIMIT_EXCEEDED",
            "PARSE_FAILED", "TIMEOUT", "UNSUPPORTED_MEDIA");
    private final String code;

    public ParserFailure(String code) {
        super(CODES.contains(code) ? code : "PARSE_FAILED");
        this.code = CODES.contains(code) ? code : "PARSE_FAILED";
    }

    public String code() { return code; }
}
