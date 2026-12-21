package com.applytrack.extraction.application.parser;

public interface CaptureOcrProvider {
    boolean available();

    String engine();

    ParsedDocument extract(String mediaType, java.io.InputStream content, java.time.Duration budget);
}
