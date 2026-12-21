package com.applytrack.extraction.adapter.parser;

import com.applytrack.extraction.application.parser.ParserFailure;
import java.time.Duration;

final class ParserTimeBudget {
    private final long startNanos;
    private final long budgetNanos;

    private ParserTimeBudget(long startNanos, long budgetNanos) {
        this.startNanos = startNanos;
        this.budgetNanos = budgetNanos;
    }

    static ParserTimeBudget start(Duration budget) {
        if (budget == null) {
            throw new ParserFailure("PARSE_FAILED");
        }
        long nanos;
        try {
            nanos = budget.toNanos();
        } catch (ArithmeticException overflow) {
            nanos = Long.MAX_VALUE;
        }
        if (nanos <= 0L) {
            throw new ParserFailure("TIMEOUT");
        }
        return new ParserTimeBudget(System.nanoTime(), nanos);
    }

    void check() {
        if (System.nanoTime() - startNanos >= budgetNanos) {
            throw new ParserFailure("TIMEOUT");
        }
    }
}
