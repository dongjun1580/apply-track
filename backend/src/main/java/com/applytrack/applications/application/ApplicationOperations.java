package com.applytrack.applications.application;

import java.time.LocalDate;
import java.util.UUID;

public interface ApplicationOperations {
    ApplicationView save(UUID owner, ApplicationInput input);

    ApplicationView detail(UUID owner, UUID id);

    ApplicationStore.Results list(UUID owner, int page, int size, String status);

    ApplicationStore.Results list(UUID owner, ApplicationListQuery query);

    ApplicationView confirmSubmission(UUID owner, UUID id, LocalDate submittedOn, Long revision);

    ApplicationView edit(UUID owner, UUID id, ApplicationEditInput input);

    void trash(UUID owner, UUID id, long revision);

    ApplicationView restore(UUID owner, UUID id, long revision);

    ApplicationStore.TrashResults listTrash(UUID owner, ApplicationTrashQuery query);
}
