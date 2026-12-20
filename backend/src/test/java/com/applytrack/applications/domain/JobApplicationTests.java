package com.applytrack.applications.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;
import static org.assertj.core.api.Assertions.assertThatIllegalStateException;

class JobApplicationTests {

    @Test
    void preparingDoesNotRequireSubmittedDocumentsOrMarkTheApplicationSubmitted() {
        var application = preparing();
        assertThat(application.companyName()).isEqualTo("Example Company");
        assertThat(application.submissionStatus()).isEqualTo(JobApplication.SubmissionStatus.PREPARING);
        assertThat(application.submittedOn()).isNull();
        assertThat(application.isTrashed()).isFalse();
    }

    @Test
    void confirmingAnActualSubmissionRecordsTheDateWithoutRequiringDocuments() {
        var application = preparing();
        application.confirmSubmission(LocalDate.of(2026, 12, 19));
        assertThat(application.submissionStatus()).isEqualTo(JobApplication.SubmissionStatus.SUBMITTED);
        assertThat(application.submittedOn()).isEqualTo(LocalDate.of(2026, 12, 19));
    }

    @Test
    void repeatingTheSameSubmissionDoesNotChangeItAndDifferentDatesRequireExplicitCorrection() {
        var application = preparing();
        var date = LocalDate.of(2026, 12, 19);
        application.confirmSubmission(date);
        application.confirmSubmission(date);
        assertThatIllegalStateException().isThrownBy(() -> application.confirmSubmission(date.plusDays(1)));
        assertThat(application.submittedOn()).isEqualTo(date);
    }

    @Test
    void trashAndRestorePreserveTheSubmittedState() {
        var application = preparing();
        var date = LocalDate.of(2026, 12, 19);
        var at = Instant.parse("2026-12-19T10:00:00Z");
        application.confirmSubmission(date);
        application.moveToTrash(at);
        application.moveToTrash(at.plusSeconds(60));
        assertThat(application.trashedAt()).isEqualTo(at);
        assertThat(application.submissionStatus()).isEqualTo(JobApplication.SubmissionStatus.SUBMITTED);
        application.restoreFromTrash();
        assertThat(application.isTrashed()).isFalse();
        assertThat(application.submissionStatus()).isEqualTo(JobApplication.SubmissionStatus.SUBMITTED);
        assertThat(application.submittedOn()).isEqualTo(date);
    }

    @Test
    void trashedApplicationsCannotBeSubmittedUntilRestored() {
        var application = preparing();
        application.moveToTrash(Instant.parse("2026-12-19T10:00:00Z"));
        assertThatIllegalStateException().isThrownBy(() -> application.confirmSubmission(LocalDate.of(2026, 12, 19)));
        assertThat(application.submissionStatus()).isEqualTo(JobApplication.SubmissionStatus.PREPARING);
        application.restoreFromTrash();
        application.confirmSubmission(LocalDate.of(2026, 12, 19));
        assertThat(application.submissionStatus()).isEqualTo(JobApplication.SubmissionStatus.SUBMITTED);
    }

    @Test
    void restoreKeepsSubmittedStateForLaterConfirmationRules() {
        var submittedOn = LocalDate.of(2026, 12, 19);
        var application = JobApplication.restore(
                UUID.randomUUID(), UUID.randomUUID(), "Example Company", "Backend Engineer",
                Deadline.unknown(), JobApplication.SubmissionStatus.SUBMITTED, submittedOn, null);
        application.confirmSubmission(submittedOn);
        assertThat(application.submissionStatus()).isEqualTo(JobApplication.SubmissionStatus.SUBMITTED);
        assertThat(application.submittedOn()).isEqualTo(submittedOn);
        assertThatIllegalStateException().isThrownBy(() -> application.confirmSubmission(submittedOn.plusDays(1)));
    }

    @Test
    void currentPostingCanBeReplacedWithoutChangingSubmissionOrTrashState() {
        var application = preparing();
        var submittedOn = LocalDate.of(2026, 12, 19);
        application.confirmSubmission(submittedOn);
        application.replaceCurrentPosting(" Edited Company ", " Edited Title ", Deadline.onDate(LocalDate.of(2027, 1, 15)));
        assertThat(application.companyName()).isEqualTo("Edited Company");
        assertThat(application.postingTitle()).isEqualTo("Edited Title");
        assertThat(application.deadline()).isEqualTo(Deadline.onDate(LocalDate.of(2027, 1, 15)));
        assertThat(application.submissionStatus()).isEqualTo(JobApplication.SubmissionStatus.SUBMITTED);
        assertThat(application.submittedOn()).isEqualTo(submittedOn);
        application.moveToTrash(Instant.parse("2026-12-19T10:00:00Z"));
        assertThatIllegalStateException().isThrownBy(() -> application.replaceCurrentPosting(
                "Other", "Title", Deadline.unknown()));
        assertThat(application.companyName()).isEqualTo("Edited Company");
        application.restoreFromTrash();
        application.replaceCurrentPosting("Restored Company", "Restored Title", Deadline.open());
        assertThat(application.companyName()).isEqualTo("Restored Company");
        assertThat(application.submissionStatus()).isEqualTo(JobApplication.SubmissionStatus.SUBMITTED);
    }

    @Test
    void blankCompanyAndPostingAreRejected() {
        assertThatIllegalArgumentException().isThrownBy(() -> JobApplication.prepare(
                UUID.randomUUID(), UUID.randomUUID(), "  ", "Backend Engineer", Deadline.unknown()));
        assertThatIllegalArgumentException().isThrownBy(() -> JobApplication.prepare(
                UUID.randomUUID(), UUID.randomUUID(), "Example Company", "\t", Deadline.unknown()));
    }

    private static JobApplication preparing() {
        return JobApplication.prepare(UUID.randomUUID(), UUID.randomUUID(), " Example Company ",
                "Backend Engineer", Deadline.unknown());
    }
}
