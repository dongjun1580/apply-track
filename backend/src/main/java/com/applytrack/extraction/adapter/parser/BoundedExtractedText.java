package com.applytrack.extraction.adapter.parser;

import com.applytrack.extraction.application.parser.ParserFailure;

final class BoundedExtractedText {
    static final int MAX_UTF16 = 100_000;

    private final ParserTimeBudget budget;
    private final StringBuilder text = new StringBuilder();
    private boolean pendingCr;
    private Character pendingHighSurrogate;

    BoundedExtractedText(ParserTimeBudget budget) {
        this.budget = budget;
    }

    void append(String chunk) {
        budget.check();
        if (chunk == null || chunk.isEmpty()) {
            return;
        }
        for (int i = 0; i < chunk.length(); i++) {
            if ((i & 0x3FF) == 0) {
                budget.check();
            }
            accept(chunk.charAt(i));
        }
    }

    void append(char ch) {
        budget.check();
        accept(ch);
    }

    String finish() {
        budget.check();
        if (pendingHighSurrogate != null) {
            throw new ParserFailure("PARSE_FAILED");
        }
        if (pendingCr) {
            appendNormalized('\n');
            pendingCr = false;
        }
        String value = text.toString();
        if (value.isBlank()) {
            throw new ParserFailure("NO_EXTRACTABLE_TEXT");
        }
        return value;
    }

    private void accept(char ch) {
        if (pendingHighSurrogate != null) {
            char high = pendingHighSurrogate;
            pendingHighSurrogate = null;
            if (!Character.isLowSurrogate(ch)) {
                throw new ParserFailure("PARSE_FAILED");
            }
            flushPendingCrAsLf();
            appendNormalized(high);
            appendNormalized(ch);
            return;
        }
        if (Character.isHighSurrogate(ch)) {
            flushPendingCrAsLf();
            pendingHighSurrogate = ch;
            return;
        }
        if (Character.isLowSurrogate(ch)) {
            throw new ParserFailure("PARSE_FAILED");
        }
        if (ch == '\r') {
            if (pendingCr) {
                appendNormalized('\n');
            }
            pendingCr = true;
            return;
        }
        if (pendingCr) {
            appendNormalized('\n');
            pendingCr = false;
            if (ch == '\n') {
                return;
            }
        }
        appendNormalized(ch);
    }

    private void flushPendingCrAsLf() {
        if (pendingCr) {
            appendNormalized('\n');
            pendingCr = false;
        }
    }

    private void appendNormalized(char ch) {
        if (ch != '\n' && ch != '\t' && (ch < 0x20 || ch == 0x7F || (ch >= 0x80 && ch <= 0x9F))) {
            throw new ParserFailure("PARSE_FAILED");
        }
        if (text.length() + 1 > MAX_UTF16) {
            throw new ParserFailure("LIMIT_EXCEEDED");
        }
        text.append(ch);
    }
}
