package com.applytrack.applications.application;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface ApplicationStore {
    ApplicationView save(UUID owner, ApplicationInput input);

    ApplicationView detail(UUID owner, UUID id);

    Results list(UUID owner, int page, int size, String status);

    Results list(UUID owner, ApplicationListQuery query, Instant now, LocalDate todayKst);

    ApplicationView confirmSubmission(UUID owner, UUID id, LocalDate submittedOn, long revision);

    ApplicationView edit(UUID owner, UUID id, ApplicationEditInput input, Instant now);

    void trash(UUID owner, UUID id, long revision, Instant now);

    ApplicationView restore(UUID owner, UUID id, long revision, Instant now);

    TrashResults listTrash(UUID owner, ApplicationTrashQuery query);

    record Results(List<ApplicationSummary> items, int page, int size, long totalElements, int totalPages) {
    }

    record TrashResults(List<TrashedApplicationSummary> items, int page, int size, long totalElements, int totalPages) {
    }
}
