package com.applytrack.lettergeneration.application;

import java.time.LocalDate;

public record GenerationBudgetStatus(
        LocalDate periodStart,
        long spentMicros,
        long reservedMicros,
        long remainingMicros,
        boolean blocked
) {
    public GenerationBudgetStatus(LocalDate p, long s, long r, long m) { this(p,s,r,m,false); }
    public GenerationBudgetStatus { if (blocked) remainingMicros = 0; }
}
