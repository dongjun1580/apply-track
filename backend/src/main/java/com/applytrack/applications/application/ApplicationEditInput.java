package com.applytrack.applications.application;

import com.applytrack.applications.domain.Deadline;

public record ApplicationEditInput(
        Long revision,
        String companyName,
        String postingTitle,
        String sourceUrl,
        String jobDescription,
        String qualifications,
        String memo,
        Deadline deadline
) {
    public ApplicationEditInput {
        if (revision == null || revision < 0) {
            throw new IllegalArgumentException("Revision is required");
        }
        companyName = ApplicationFields.required(companyName, 200);
        postingTitle = ApplicationFields.required(postingTitle, 300);
        sourceUrl = ApplicationFields.sourceUrl(sourceUrl);
        jobDescription = ApplicationFields.optional(jobDescription, 20000);
        qualifications = ApplicationFields.optional(qualifications, 20000);
        memo = ApplicationFields.optional(memo, 10000);
        deadline = ApplicationFields.deadline(deadline, true);
    }
}
