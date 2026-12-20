package com.applytrack.applications.application;

public record SubmittedPosting(
        String companyName,
        String postingTitle,
        String sourceUrl,
        String jobDescription,
        String qualifications
) {
}
