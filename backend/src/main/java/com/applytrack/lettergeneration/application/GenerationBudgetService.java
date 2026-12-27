package com.applytrack.lettergeneration.application;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Objects;
import java.util.UUID;

public final class GenerationBudgetService implements GenerationBudgetOperations {
    private final GenerationBudgetStore store;
    private final Clock clock;

    public GenerationBudgetService(GenerationBudgetStore store, Clock clock) {
        this.store = Objects.requireNonNull(store, "Generation budget store is required");
        this.clock = Objects.requireNonNull(clock, "Clock is required");
    }

    public GenerationBudgetStatus status(GenerationBillingPolicy policy) {
        if (policy == null) {
            throw new GenerationBudgetFailure.Unavailable();
        }
        return store.status(policy, currentPeriod());
    }

    public GenerationBudgetReservation reserve(
            UUID jobId,
            UUID applicationId,
            GenerationBillingPolicy policy,
            long inputTokensUpperBound
    ) {
        if (jobId == null || applicationId == null || policy == null || inputTokensUpperBound < 0) {
            throw new GenerationBudgetFailure.Unavailable();
        }
        if (policy.exceedsCallBudget(inputTokensUpperBound)) {
            throw new GenerationBudgetFailure.LimitExceeded();
        }
        return store.reserve(jobId, applicationId, policy, inputTokensUpperBound, currentPeriod(), nowMicros());
    }

    public void settle(GenerationBudgetReservation reservation, GenerationUsage usage) {
        if (reservation == null || reservation.id() == null || reservation.jobId() == null || usage == null) {
            throw new GenerationBudgetFailure.Unavailable();
        }
        store.settle(reservation, usage, nowMicros());
    }

    public void hold(GenerationBudgetReservation reservation) {
        if (reservation == null || reservation.id() == null || reservation.jobId() == null) {
            throw new GenerationBudgetFailure.Unavailable();
        }
        store.hold(reservation, nowMicros());
    }

    private LocalDate currentPeriod() {
        return LocalDate.ofInstant(clock.instant(), ZoneOffset.UTC).withDayOfMonth(1);
    }

    private OffsetDateTime nowMicros() {
        return OffsetDateTime.ofInstant(clock.instant().truncatedTo(ChronoUnit.MICROS), ZoneOffset.UTC);
    }
}
