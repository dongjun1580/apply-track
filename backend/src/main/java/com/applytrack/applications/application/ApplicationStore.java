package com.applytrack.applications.application;

import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public interface ApplicationStore {
    ApplicationView save(UUID owner, ApplicationInput input);

    ApplicationView detail(UUID owner, UUID id);

    Results list(UUID owner, int page, int size, String status);

    ApplicationView confirmSubmission(UUID owner, UUID id, LocalDate submittedOn, long revision);

    record Results(List<ApplicationSummary> items, int page, int size, long totalElements, int totalPages) {
    }
}
