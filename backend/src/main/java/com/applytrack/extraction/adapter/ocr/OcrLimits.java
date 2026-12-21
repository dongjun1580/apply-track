package com.applytrack.extraction.adapter.ocr;

import java.time.Duration;

final class OcrLimits {
    static final String ENGINE = "tesseract-5.5.6-kor-eng";
    static final String REQUIRED_VERSION = "5.5.6";
    static final String PNG_MEDIA = "image/png";
    static final String JPEG_MEDIA = "image/jpeg";
    static final long MAX_INPUT_BYTES = 10_485_760L;
    static final int MAX_EDGE_PIXELS = 6000;
    static final long MAX_PIXELS = 12_000_000L;
    static final int MAX_TEXT_UTF16 = 100_000;
    // 100000 UTF-16 units of well-formed UTF-8 need at most 300000 bytes.
    static final int MAX_STDOUT_BYTES = 400_000;
    static final int MAX_PROBE_STDOUT_BYTES = 16_384;
    static final Duration MAX_WALL_BUDGET = Duration.ofSeconds(30);
    static final Duration DEFAULT_PROBE_BUDGET = Duration.ofSeconds(5);
    // Wall clock stays 30s. After that, TERM/KILL, retained-handle waits, stream close,
    // and drain joins share this bounded cleanup grace, so a timeout path is 30s + 1s.
    static final Duration TERMINATION_GRACE = Duration.ofSeconds(1);
    static final long PROCESS_POLL_MILLIS = 25L;
    static final int READ_BUFFER = 8192;

    private OcrLimits() {
    }
}
