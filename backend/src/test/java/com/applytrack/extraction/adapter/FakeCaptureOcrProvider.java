package com.applytrack.extraction.adapter;

import com.applytrack.extraction.application.parser.CaptureOcrProvider;
import com.applytrack.extraction.application.parser.ParsedDocument;
import com.applytrack.extraction.application.parser.ParserFailure;
import com.applytrack.extraction.domain.CaptureOcrLimits;
import java.io.IOException;
import java.io.InputStream;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicInteger;

public final class FakeCaptureOcrProvider implements CaptureOcrProvider {
    private volatile boolean available = true;
    private volatile String text = "캡처에서 읽은 문항 원문";
    private volatile String failureCode;
    private volatile RuntimeException unexpected;
    private final AtomicBoolean closed = new AtomicBoolean();
    private final AtomicInteger extracts = new AtomicInteger();

    public void reset() {
        available = true;
        text = "캡처에서 읽은 문항 원문";
        failureCode = null;
        unexpected = null;
        closed.set(false);
        extracts.set(0);
    }

    public void available(boolean available) {
        this.available = available;
    }

    public void succeed(String text) {
        this.text = text;
        this.failureCode = null;
        this.unexpected = null;
    }

    public void fail(String code) {
        this.failureCode = code;
        this.unexpected = null;
    }

    public boolean closed() {
        return closed.get();
    }

    public int extracts() {
        return extracts.get();
    }

    public boolean available() {
        return available;
    }

    public String engine() {
        return CaptureOcrLimits.ENGINE;
    }

    public ParsedDocument extract(String mediaType, InputStream content, Duration budget) {
        extracts.incrementAndGet();
        try {
            if (!CaptureOcrLimits.acceptedMedia(mediaType)) {
                throw new ParserFailure("UNSUPPORTED_MEDIA");
            }
            if (unexpected != null) {
                throw unexpected;
            }
            if (failureCode != null) {
                throw new ParserFailure(failureCode);
            }
            return new ParsedDocument(text, null, List.of("PARSER_HINT"));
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
