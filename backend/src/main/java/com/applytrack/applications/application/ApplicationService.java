package com.applytrack.applications.application;

import java.time.Clock;
import java.time.LocalDate;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;

public final class ApplicationService implements ApplicationOperations {
    private final ApplicationStore store;
    private final Clock clock;

    public ApplicationService(ApplicationStore store, Clock clock) {
        this.store = store;
        this.clock = Objects.requireNonNull(clock, "Clock is required");
    }

    public ApplicationView save(UUID owner, ApplicationInput input) {
        return store.save(owner, input);
    }

    public ApplicationView detail(UUID owner, UUID id) {
        return store.detail(owner, id);
    }

    public ApplicationStore.Results list(UUID owner, int page, int size, String status) {
        if (page < 0 || size < 1 || size > 100 || status != null && !Set.of("PREPARING", "SUBMITTED").contains(status)) {
            throw new IllegalArgumentException("Invalid page or status");
        }
        return store.list(owner, page, size, status);
    }

    public ApplicationView confirmSubmission(UUID owner, UUID id, LocalDate submittedOn, Long revision) {
        if (submittedOn == null || revision == null || revision < 0) {
            throw new ApplicationFailure.InvalidSubmission();
        }
        if (submittedOn.isAfter(LocalDate.now(clock))) {
            throw new ApplicationFailure.InvalidSubmission();
        }
        return store.confirmSubmission(owner, id, submittedOn, revision);
    }
}
