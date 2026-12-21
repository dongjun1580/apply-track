package com.applytrack.extraction.application.parser;

import java.io.InputStream;
import java.time.Duration;

public interface DocumentTextParser {
    String engine(String mediaType);

    ParsedDocument extract(String mediaType, InputStream content, Duration budget);
}
