package com.applytrack.applications.application;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

public record TrashedApplicationSummary(
        UUID id,
        String companyName,
        String postingTitle,
        String submissionStatus,
        LocalDate submittedOn,
        long revision,
        OffsetDateTime trashedAt
) {
}
