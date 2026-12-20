package com.applytrack.applications.application;

import com.applytrack.applications.domain.Deadline;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.UUID;

public record ApplicationView(
        UUID id,
        String companyName,
        String postingTitle,
        String sourceUrl,
        String jobDescription,
        String qualifications,
        String memo,
        Deadline deadline,
        String submissionStatus,
        LocalDate submittedOn,
        SubmittedPosting submittedPosting,
        long revision,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
}
