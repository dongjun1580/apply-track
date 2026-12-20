package com.applytrack.applications.application;

import java.time.LocalDate;
import java.util.UUID;

public interface ApplicationOperations {
    ApplicationView save(UUID owner, ApplicationInput input);

    ApplicationView detail(UUID owner, UUID id);

    ApplicationStore.Results list(UUID owner, int page, int size, String status);

    ApplicationView confirmSubmission(UUID owner, UUID id, LocalDate submittedOn, Long revision);
}
