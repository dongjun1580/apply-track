package com.applytrack.applications.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.Objects;
import java.util.UUID;

public final class JobApplication {

    private final UUID id;
    private final UUID ownerId;
    private String companyName;
    private String postingTitle;
    private Deadline deadline;
    private SubmissionStatus submissionStatus;
    private LocalDate submittedOn;
    private Instant trashedAt;

    private JobApplication(UUID id, UUID ownerId, String companyName, String postingTitle, Deadline deadline) {
        this.id = Objects.requireNonNull(id, "Application ID is required");
        this.ownerId = Objects.requireNonNull(ownerId, "Owner ID is required");
        this.companyName = requireText(companyName, "Company name");
        this.postingTitle = requireText(postingTitle, "Posting title");
        this.deadline = Objects.requireNonNull(deadline, "Deadline classification is required");
        this.submissionStatus = SubmissionStatus.PREPARING;
    }

    public static JobApplication prepare(UUID id, UUID ownerId, String companyName, String postingTitle, Deadline deadline) {
        return new JobApplication(id, ownerId, companyName, postingTitle, deadline);
    }

    public static JobApplication restore(
            UUID id,
            UUID ownerId,
            String companyName,
            String postingTitle,
            Deadline deadline,
            SubmissionStatus submissionStatus,
            LocalDate submittedOn,
            Instant trashedAt
    ) {
        var application = new JobApplication(id, ownerId, companyName, postingTitle, deadline);
        Objects.requireNonNull(submissionStatus, "Submission status is required");
        if (submissionStatus == SubmissionStatus.PREPARING) {
            if (submittedOn != null) {
                throw new IllegalArgumentException("A preparing application cannot have a submission date");
            }
        } else if (submittedOn == null) {
            throw new IllegalArgumentException("A submitted application requires a submission date");
        } else {
            application.submissionStatus = SubmissionStatus.SUBMITTED;
            application.submittedOn = submittedOn;
        }
        application.trashedAt = trashedAt;
        return application;
    }

    public void replaceCurrentPosting(String companyName, String postingTitle, Deadline deadline) {
        if (isTrashed()) {
            throw new IllegalStateException("Restore the application before editing");
        }
        this.companyName = requireText(companyName, "Company name");
        this.postingTitle = requireText(postingTitle, "Posting title");
        this.deadline = Objects.requireNonNull(deadline, "Deadline classification is required");
    }

    public void confirmSubmission(LocalDate submittedOn) {
        Objects.requireNonNull(submittedOn, "Submission date is required");
        if (isTrashed()) {
            throw new IllegalStateException("Restore the application before confirming submission");
        }
        if (submissionStatus == SubmissionStatus.SUBMITTED) {
            if (!this.submittedOn.equals(submittedOn)) {
                throw new IllegalStateException("A confirmed submission date requires an explicit correction");
            }
            return;
        }
        this.submittedOn = submittedOn;
        this.submissionStatus = SubmissionStatus.SUBMITTED;
    }

    public void moveToTrash(Instant at) {
        Objects.requireNonNull(at, "Trash timestamp is required");
        if (!isTrashed()) this.trashedAt = at;
    }

    public void restoreFromTrash() {
        this.trashedAt = null;
    }

    public UUID id() { return id; }
    public UUID ownerId() { return ownerId; }
    public String companyName() { return companyName; }
    public String postingTitle() { return postingTitle; }
    public Deadline deadline() { return deadline; }
    public SubmissionStatus submissionStatus() { return submissionStatus; }
    public LocalDate submittedOn() { return submittedOn; }
    public Instant trashedAt() { return trashedAt; }
    public boolean isTrashed() { return trashedAt != null; }

    private static String requireText(String value, String field) {
        if (value == null || value.isBlank()) throw new IllegalArgumentException(field + " is required");
        return value.strip();
    }

    public enum SubmissionStatus { PREPARING, SUBMITTED }
}
