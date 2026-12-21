package com.applytrack.extraction.adapter;

import com.applytrack.extraction.application.parser.DocumentTextParser;
import com.applytrack.extraction.application.parser.ParsedDocument;
import com.applytrack.extraction.application.parser.ParserFailure;
import com.applytrack.extraction.domain.ExtractionLimits;
import java.io.IOException;
import java.io.InputStream;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

public final class FakeDocumentTextParser implements DocumentTextParser {
    private volatile String text = "추출된 이력서 본문";
    private volatile Integer pdfPageCount = 1;
    private volatile String failureCode;
    private volatile RuntimeException unexpected;
    private final AtomicBoolean closed = new AtomicBoolean();
    private final AtomicInteger extracts = new AtomicInteger();

    public void reset() {
        text = "추출된 이력서 본문";
        pdfPageCount = 1;
        failureCode = null;
        unexpected = null;
        closed.set(false);
        extracts.set(0);
    }

    public void succeed(String text, Integer pdfPageCount) {
        this.text = text;
        this.pdfPageCount = pdfPageCount;
        this.failureCode = null;
        this.unexpected = null;
    }

    public void fail(String code) {
        this.failureCode = code;
        this.unexpected = null;
    }

    public void crash(RuntimeException error) {
        this.unexpected = error;
        this.failureCode = null;
    }

    public boolean closed() {
        return closed.get();
    }

    public int extracts() {
        return extracts.get();
    }

    public String engine(String mediaType) {
        if (ExtractionLimits.PDF_MEDIA.equals(mediaType)) {
            return "pdfbox-3.0.8";
        }
        if (ExtractionLimits.DOCX_MEDIA.equals(mediaType)) {
            return "poi-6.0.1";
        }
        throw new ParserFailure("UNSUPPORTED_MEDIA");
    }

    public ParsedDocument extract(String mediaType, InputStream content, Duration budget) {
        extracts.incrementAndGet();
        try {
            if (unexpected != null) {
                throw unexpected;
            }
            if (failureCode != null) {
                throw new ParserFailure(failureCode);
            }
            Integer pages = ExtractionLimits.DOCX_MEDIA.equals(mediaType) ? 3 : pdfPageCount;
            return new ParsedDocument(text, pages, List.of("PARSER_HINT"));
        } finally {
            close(content);
        }
    }

    private void close(InputStream content) {
        if (content == null) {
            return;
        }
        try {
            content.close();
            closed.set(true);
        } catch (IOException ignored) {
            closed.set(true);
        }
    }
}
