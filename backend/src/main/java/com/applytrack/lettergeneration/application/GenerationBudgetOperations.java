package com.applytrack.lettergeneration.application;

import java.util.UUID;

public interface GenerationBudgetOperations {
    GenerationBudgetStatus status(GenerationBillingPolicy policy);

    GenerationBudgetReservation reserve(
            UUID jobId,
            UUID applicationId,
            GenerationBillingPolicy policy,
            long inputTokensUpperBound
    );

    void settle(GenerationBudgetReservation reservation, GenerationUsage usage);

    void hold(GenerationBudgetReservation reservation);
}
