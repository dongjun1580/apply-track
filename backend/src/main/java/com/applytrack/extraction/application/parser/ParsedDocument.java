package com.applytrack.extraction.application.parser;

import java.util.List;
import java.util.Objects;

public record ParsedDocument(String text, Integer pageCount, List<String> warnings) {
    public ParsedDocument {
        Objects.requireNonNull(text, "text");
        warnings = List.copyOf(warnings);
        if (text.isBlank()) throw new ParserFailure("NO_EXTRACTABLE_TEXT");
        if (text.length() > 100_000) throw new ParserFailure("LIMIT_EXCEEDED");
        if (pageCount != null && (pageCount < 1 || pageCount > 100)) throw new ParserFailure("LIMIT_EXCEEDED");
    }
}
