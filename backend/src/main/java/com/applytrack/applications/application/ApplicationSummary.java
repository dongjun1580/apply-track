package com.applytrack.applications.application;

import com.applytrack.applications.domain.Deadline;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

public record ApplicationSummary(
        UUID id,
        String companyName,
        String postingTitle,
        Deadline deadline,
        String submissionStatus,
        LocalDate submittedOn,
        long revision,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
}
