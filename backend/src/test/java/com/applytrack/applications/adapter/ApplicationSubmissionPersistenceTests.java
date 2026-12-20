package com.applytrack.applications.adapter;

import com.applytrack.applications.application.ApplicationFailure;
import com.applytrack.applications.application.ApplicationInput;
import com.applytrack.applications.application.ApplicationOperations;
import com.applytrack.applications.application.ApplicationStore;
import com.applytrack.applications.application.ApplicationView;
import com.applytrack.applications.application.SubmittedPosting;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
class ApplicationSubmissionPersistenceTests {
    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

    @Autowired ApplicationOperations operations;
    @Autowired ApplicationStore store;
    @Autowired JdbcTemplate jdbc;

    private final List<UUID> createdOwners = new ArrayList<>();

    @AfterEach
    void cleanup() {
        for (UUID owner : createdOwners) {
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void firstConfirmationSubmitsAndIncrementsRevisionOnce() {
        var owner = owner();
        var saved = save(owner, "Backend Engineer");
        assertThat(saved.revision()).isZero();
        assertThat(saved.submissionStatus()).isEqualTo("PREPARING");
        assertThat(saved.submittedOn()).isNull();
        assertThat(saved.submittedPosting()).isNull();

        var submittedOn = today();
        var confirmed = operations.confirmSubmission(owner, saved.id(), submittedOn, saved.revision());

        assertThat(confirmed.submissionStatus()).isEqualTo("SUBMITTED");
        assertThat(confirmed.submittedOn()).isEqualTo(submittedOn);
        assertThat(confirmed.revision()).isEqualTo(1);
        assertThat(confirmed.updatedAt()).isAfterOrEqualTo(saved.updatedAt());
        assertThat(confirmed.submittedPosting()).isEqualTo(new SubmittedPosting(
                saved.companyName(), saved.postingTitle(), saved.sourceUrl(),
                saved.jobDescription(), saved.qualifications()));
        assertThat(store.list(owner, 0, 20, "SUBMITTED").items())
                .singleElement()
                .satisfies(summary -> {
                    assertThat(summary.submittedOn()).isEqualTo(submittedOn);
                    assertThat(summary.revision()).isEqualTo(1);
                });
        assertThat(operations.save(owner, input(UUID.randomUUID(), "Replay still works")).revision()).isZero();
        assertThat(operations.save(owner, input(savedRequest(saved.id()), "Backend Engineer")).id()).isEqualTo(saved.id());
    }

    @Test
    void sameDateReplayReturnsUnchangedDetailEvenWithStaleRevision() {
        var owner = owner();
        var saved = save(owner, "Replay");
        var submittedOn = today();
        var confirmed = operations.confirmSubmission(owner, saved.id(), submittedOn, 0L);

        var replayed = operations.confirmSubmission(owner, saved.id(), submittedOn, 0L);

        assertThat(replayed.revision()).isEqualTo(confirmed.revision());
        assertThat(replayed.updatedAt()).isEqualTo(confirmed.updatedAt());
        assertThat(replayed.submittedOn()).isEqualTo(submittedOn);
        assertThat(replayed.submittedPosting()).isEqualTo(confirmed.submittedPosting());
        assertThat(replayed.submissionStatus()).isEqualTo("SUBMITTED");
    }

    @Test
    void differentConfirmedDateIsASubmissionConflict() {
        var owner = owner();
        var saved = save(owner, "Conflict date");
        var submittedOn = today();
        operations.confirmSubmission(owner, saved.id(), submittedOn, 0L);

        assertThatThrownBy(() -> operations.confirmSubmission(owner, saved.id(), submittedOn.minusDays(1), 1L))
                .isInstanceOf(ApplicationFailure.SubmissionConflict.class);
        assertThat(operations.detail(owner, saved.id()).submittedOn()).isEqualTo(submittedOn);
        assertThat(operations.detail(owner, saved.id()).revision()).isEqualTo(1);
    }

    @Test
    void preparingStaleRevisionIsRejected() {
        var owner = owner();
        var saved = save(owner, "Stale");

        assertThatThrownBy(() -> operations.confirmSubmission(owner, saved.id(), today(), 1L))
                .isInstanceOf(ApplicationFailure.RevisionConflict.class);
        var current = operations.detail(owner, saved.id());
        assertThat(current.submissionStatus()).isEqualTo("PREPARING");
        assertThat(current.revision()).isZero();
        assertThat(current.submittedOn()).isNull();
    }

    @Test
    void snapshotStaysAfterCurrentPostingIsEdited() {
        var owner = owner();
        var saved = operations.save(owner, new ApplicationInput(
                UUID.randomUUID(), "Original Company", "Original Title", "https://example.com/original",
                "Original description", "Original qualifications", "memo", null));
        var confirmed = operations.confirmSubmission(owner, saved.id(), today(), 0L);

        jdbc.update("""
                update job_application
                set company_name=?, posting_title=?, source_url=?, job_description=?, qualifications=?
                where id=?
                """, "Edited Company", "Edited Title", "https://example.com/edited",
                "Edited description", "Edited qualifications", saved.id());

        var replayed = operations.confirmSubmission(owner, saved.id(), confirmed.submittedOn(), 0L);
        assertThat(replayed.companyName()).isEqualTo("Edited Company");
        assertThat(replayed.postingTitle()).isEqualTo("Edited Title");
        assertThat(replayed.submittedPosting()).isEqualTo(confirmed.submittedPosting());
        assertThat(replayed.submittedPosting().companyName()).isEqualTo("Original Company");
        assertThat(replayed.revision()).isEqualTo(1);
        assertThat(replayed.updatedAt()).isEqualTo(confirmed.updatedAt());
    }

    @Test
    void legacySubmittedReplayDoesNotBackfillSnapshot() {
        var owner = owner();
        var saved = save(owner, "Legacy");
        var submittedOn = today();
        jdbc.update("update job_application set submission_status='SUBMITTED', submitted_on=? where id=?",
                submittedOn, saved.id());

        var replayed = operations.confirmSubmission(owner, saved.id(), submittedOn, 0L);

        assertThat(replayed.submissionStatus()).isEqualTo("SUBMITTED");
        assertThat(replayed.submittedOn()).isEqualTo(submittedOn);
        assertThat(replayed.submittedPosting()).isNull();
        assertThat(replayed.revision()).isZero();
        assertThat(jdbc.queryForObject(
                "select submitted_company_name from job_application where id=?", String.class, saved.id())).isNull();
    }

    @Test
    void missingTrashAndOtherOwnerAreNotFound() {
        var owner = owner();
        var other = owner();
        var saved = save(owner, "Hidden");

        assertThatThrownBy(() -> operations.confirmSubmission(owner, UUID.randomUUID(), today(), 0L))
                .isInstanceOf(ApplicationFailure.Missing.class);
        assertThatThrownBy(() -> operations.confirmSubmission(other, saved.id(), today(), 0L))
                .isInstanceOf(ApplicationFailure.Missing.class);

        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", saved.id());
        assertThatThrownBy(() -> operations.confirmSubmission(owner, saved.id(), today(), 0L))
                .isInstanceOf(ApplicationFailure.Missing.class);
    }

    @Test
    void futureOrInvalidSubmissionInputIsRejected() {
        var owner = owner();
        var saved = save(owner, "Invalid");

        assertThatThrownBy(() -> operations.confirmSubmission(owner, saved.id(), today().plusDays(1), 0L))
                .isInstanceOf(ApplicationFailure.InvalidSubmission.class);
        assertThatThrownBy(() -> operations.confirmSubmission(owner, saved.id(), null, 0L))
                .isInstanceOf(ApplicationFailure.InvalidSubmission.class);
        assertThatThrownBy(() -> operations.confirmSubmission(owner, saved.id(), today(), null))
                .isInstanceOf(ApplicationFailure.InvalidSubmission.class);
        assertThatThrownBy(() -> operations.confirmSubmission(owner, saved.id(), today(), -1L))
                .isInstanceOf(ApplicationFailure.InvalidSubmission.class);
        assertThat(operations.detail(owner, saved.id()).submissionStatus()).isEqualTo("PREPARING");
    }

    @Test
    void concurrentSameDateConfirmationsBothSucceedWithRevisionOne() throws Exception {
        var owner = owner();
        var saved = save(owner, "Concurrent same");
        var submittedOn = today();

        var results = confirmConcurrently(owner, saved.id(), submittedOn, submittedOn);

        assertThat(results.views()).hasSize(2);
        assertThat(results.errors()).isEmpty();
        assertThat(results.views()).allSatisfy(view -> {
            assertThat(view.submissionStatus()).isEqualTo("SUBMITTED");
            assertThat(view.submittedOn()).isEqualTo(submittedOn);
            assertThat(view.revision()).isEqualTo(1);
        });
        assertThat(operations.detail(owner, saved.id()).revision()).isEqualTo(1);
    }

    @Test
    void concurrentDifferentDateConfirmationsLeaveOneConflict() throws Exception {
        var owner = owner();
        var saved = save(owner, "Concurrent different");
        var firstDate = today();
        var secondDate = firstDate.minusDays(1);

        var results = confirmConcurrently(owner, saved.id(), firstDate, secondDate);

        assertThat(results.views()).hasSize(1);
        assertThat(results.errors()).hasSize(1);
        assertThat(results.errors().getFirst()).isInstanceOf(ApplicationFailure.SubmissionConflict.class);
        var current = operations.detail(owner, saved.id());
        assertThat(current.submissionStatus()).isEqualTo("SUBMITTED");
        assertThat(current.revision()).isEqualTo(1);
        assertThat(current.submittedOn()).isIn(firstDate, secondDate);
        assertThat(results.views().getFirst().submittedOn()).isEqualTo(current.submittedOn());
    }

    private ConcurrentResult confirmConcurrently(UUID owner, UUID id, LocalDate first, LocalDate second) throws Exception {
        try (var executor = Executors.newFixedThreadPool(2)) {
            var barrier = new CyclicBarrier(2);
            List<Callable<ApplicationView>> tasks = List.of(
                    () -> {
                        barrier.await(10, TimeUnit.SECONDS);
                        return operations.confirmSubmission(owner, id, first, 0L);
                    },
                    () -> {
                        barrier.await(10, TimeUnit.SECONDS);
                        return operations.confirmSubmission(owner, id, second, 0L);
                    }
            );
            var views = new ArrayList<ApplicationView>();
            var errors = new ArrayList<Throwable>();
            for (var future : executor.invokeAll(tasks)) {
                try {
                    views.add(future.get());
                } catch (Exception error) {
                    errors.add(error.getCause() == null ? error : error.getCause());
                }
            }
            return new ConcurrentResult(views, errors);
        }
    }

    private UUID owner() {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into app_user(id) values(?)", id);
        createdOwners.add(id);
        return id;
    }

    private ApplicationView save(UUID owner, String title) {
        return operations.save(owner, input(UUID.randomUUID(), title));
    }

    private ApplicationInput input(UUID request, String title) {
        return new ApplicationInput(request, "Example", title, "https://example.com/job",
                "Job description", "Qualifications", null, null);
    }

    private UUID savedRequest(UUID applicationId) {
        return jdbc.queryForObject("select request_id from job_application where id=?", UUID.class, applicationId);
    }

    private static LocalDate today() {
        return LocalDate.now(SEOUL);
    }

    private record ConcurrentResult(List<ApplicationView> views, List<Throwable> errors) {
    }
}
