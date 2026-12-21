package com.applytrack.extraction.application.parser;

import java.io.InputStream;
import java.time.Duration;

public final class UnavailableCaptureOcrProvider implements CaptureOcrProvider {
    public static final UnavailableCaptureOcrProvider INSTANCE = new UnavailableCaptureOcrProvider();

    private UnavailableCaptureOcrProvider() {
    }

    public boolean available() {
        return false;
    }

    public String engine() {
        return "tesseract-5.5.6-kor-eng";
    }

    public ParsedDocument extract(String mediaType, InputStream content, Duration budget) {
        throw new ParserFailure("PARSE_FAILED");
    }
}
