package com.applytrack.lettergeneration.application;

import java.time.LocalDate;

public record GenerationBudgetStatus(
        LocalDate periodStart,
        long spentMicros,
        long reservedMicros,
        long remainingMicros,
        boolean blocked
) {
}
