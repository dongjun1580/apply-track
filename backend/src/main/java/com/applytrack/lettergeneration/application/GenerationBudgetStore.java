package com.applytrack.lettergeneration.application;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

public interface GenerationBudgetStore {
    GenerationBudgetStatus status(GenerationBillingPolicy policy, LocalDate periodStart);

    GenerationBudgetReservation reserve(
            UUID jobId,
            UUID applicationId,
            GenerationBillingPolicy policy,
            long inputTokensUpperBound,
            LocalDate periodStart,
            OffsetDateTime now
    );

    void settle(
            GenerationBudgetReservation reservation,
            GenerationUsage usage,
            OffsetDateTime now
    );

    void hold(GenerationBudgetReservation reservation, OffsetDateTime now);
}
