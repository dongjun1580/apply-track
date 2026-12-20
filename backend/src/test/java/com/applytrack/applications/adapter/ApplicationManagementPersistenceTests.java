package com.applytrack.applications.adapter;

import com.applytrack.applications.application.ApplicationEditInput;
import com.applytrack.applications.application.ApplicationFailure;
import com.applytrack.applications.application.ApplicationInput;
import com.applytrack.applications.application.ApplicationOperations;
import com.applytrack.applications.application.ApplicationStore;
import com.applytrack.applications.application.ApplicationTrashQuery;
import com.applytrack.applications.application.ApplicationView;
import com.applytrack.applications.application.SubmittedPosting;
import com.applytrack.applications.application.TrashedApplicationSummary;
import com.applytrack.applications.domain.Deadline;
import java.time.LocalDate;
import java.time.OffsetDateTime;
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
class ApplicationManagementPersistenceTests {
    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

    @Autowired ApplicationOperations operations;
    @Autowired ApplicationStore store;
    @Autowired JdbcTemplate jdbc;

    private final List<UUID> createdOwners = new ArrayList<>();

    @AfterEach
    void cleanup() {
        for (UUID owner : createdOwners) {
            jdbc.update("delete from question where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void editReplacesCurrentContentAndKeepsRegistrationSnapshotAndChildRows() {
        var owner = owner();
        UUID request = UUID.randomUUID();
        var original = operations.save(owner, input(request, "Original Title"));
        var confirmed = operations.confirmSubmission(owner, original.id(), today(), original.revision());
        UUID questionId = insertQuestion(owner, original.id());
        String fingerprint = fingerprint(original.id());
        OffsetDateTime createdAt = createdAt(original.id());
        long preparationRevision = preparationRevision(original.id());

        var edited = operations.edit(owner, original.id(), edit(
                confirmed.revision(), "Edited Company", "Edited Title", "https://example.com/edited",
                "Edited description", "Edited qualifications", "Edited memo", Deadline.onDate(LocalDate.of(2027, 2, 1))));

        assertThat(edited.companyName()).isEqualTo("Edited Company");
        assertThat(edited.postingTitle()).isEqualTo("Edited Title");
        assertThat(edited.sourceUrl()).isEqualTo("https://example.com/edited");
        assertThat(edited.jobDescription()).isEqualTo("Edited description");
        assertThat(edited.qualifications()).isEqualTo("Edited qualifications");
        assertThat(edited.memo()).isEqualTo("Edited memo");
        assertThat(edited.deadline()).isEqualTo(Deadline.onDate(LocalDate.of(2027, 2, 1)));
        assertThat(edited.revision()).isEqualTo(confirmed.revision() + 1);
        assertThat(edited.createdAt()).isEqualTo(original.createdAt());
        assertThat(edited.createdAt().toInstant()).isEqualTo(createdAt.toInstant());
        assertThat(edited.submissionStatus()).isEqualTo("SUBMITTED");
        assertThat(edited.submittedOn()).isEqualTo(confirmed.submittedOn());
        assertThat(edited.submittedPosting()).isEqualTo(confirmed.submittedPosting());
        assertThat(edited.submittedPosting()).isEqualTo(new SubmittedPosting(
                "Example", "Original Title", "https://example.com/job", "Job description", "Qualifications"));
        assertThat(fingerprint(original.id())).isEqualTo(fingerprint);
        assertThat(requestId(original.id())).isEqualTo(request);
        assertThat(preparationRevision(original.id())).isEqualTo(preparationRevision);
        assertThat(jdbc.queryForObject("select prompt from question where id=?", String.class, questionId))
                .isEqualTo("보존 문항");

        var replayed = operations.save(owner, input(request, "Original Title"));
        assertThat(replayed.id()).isEqualTo(original.id());
        assertThat(replayed.postingTitle()).isEqualTo("Edited Title");
        assertThatThrownBy(() -> operations.save(owner, input(request, "Edited Title")))
                .isInstanceOf(ApplicationFailure.Conflict.class);
    }

    @Test
    void sameNormalizedContentReturnsCurrentViewEvenWithStaleRevision() {
        var owner = owner();
        var saved = operations.save(owner, input(UUID.randomUUID(), "Same"));
        var edited = operations.edit(owner, saved.id(), edit(
                0L, "Example", "Same", "https://example.com/job", "Job description", "Qualifications", "memo",
                Deadline.unknown()));
        var replayed = operations.edit(owner, saved.id(), edit(
                0L, " Example ", " Same ", "https://example.com/job", "Job description", "Qualifications", "memo",
                Deadline.unknown()));
        assertThat(replayed.revision()).isEqualTo(edited.revision());
        assertThat(replayed.updatedAt()).isEqualTo(edited.updatedAt());
        assertThat(replayed.memo()).isEqualTo("memo");
    }

    @Test
    void staleDifferentEditIsRejectedAndLeavesStoredValues() {
        var owner = owner();
        var saved = operations.save(owner, input(UUID.randomUUID(), "Stale"));
        operations.edit(owner, saved.id(), edit(
                0L, "Example", "Changed", "https://example.com/job", "Job description", "Qualifications", null,
                Deadline.unknown()));
        assertThatThrownBy(() -> operations.edit(owner, saved.id(), edit(
                0L, "Example", "Other", null, null, null, null, Deadline.open())))
                .isInstanceOf(ApplicationFailure.RevisionConflict.class);
        var current = operations.detail(owner, saved.id());
        assertThat(current.postingTitle()).isEqualTo("Changed");
        assertThat(current.revision()).isEqualTo(1);
        assertThat(current.sourceUrl()).isEqualTo("https://example.com/job");
    }

    @Test
    void trashAndRestoreAreIdempotentAndPreserveSubmissionState() {
        var owner = owner();
        var saved = operations.save(owner, input(UUID.randomUUID(), "Trash"));
        var confirmed = operations.confirmSubmission(owner, saved.id(), today(), 0L);
        operations.trash(owner, saved.id(), confirmed.revision());
        var trashed = trashRow(saved.id());
        operations.trash(owner, saved.id(), 0L);
        assertThat(trashRow(saved.id())).isEqualTo(trashed);
        assertThatThrownBy(() -> operations.detail(owner, saved.id())).isInstanceOf(ApplicationFailure.Missing.class);
        assertThatThrownBy(() -> operations.edit(owner, saved.id(), edit(
                trashed.revision(), "Example", "Trash", null, null, null, null, Deadline.unknown())))
                .isInstanceOf(ApplicationFailure.Missing.class);
        assertThat(store.list(owner, 0, 20, null).totalElements()).isZero();

        var restored = operations.restore(owner, saved.id(), trashed.revision());
        assertThat(restored.submissionStatus()).isEqualTo("SUBMITTED");
        assertThat(restored.submittedOn()).isEqualTo(confirmed.submittedOn());
        assertThat(restored.submittedPosting()).isEqualTo(confirmed.submittedPosting());
        assertThat(restored.revision()).isEqualTo(trashed.revision() + 1);
        var replayed = operations.restore(owner, saved.id(), 0L);
        assertThat(replayed.revision()).isEqualTo(restored.revision());
        assertThat(replayed.updatedAt()).isEqualTo(restored.updatedAt());
        assertThat(operations.detail(owner, saved.id()).id()).isEqualTo(saved.id());
    }

    @Test
    void staleTrashAndRestoreConflictsLeaveCurrentState() {
        var owner = owner();
        var saved = operations.save(owner, input(UUID.randomUUID(), "Conflict"));
        operations.edit(owner, saved.id(), edit(
                0L, "Example", "Conflicted", null, null, null, null, Deadline.unknown()));
        assertThatThrownBy(() -> operations.trash(owner, saved.id(), 0L))
                .isInstanceOf(ApplicationFailure.RevisionConflict.class);
        assertThat(operations.detail(owner, saved.id()).revision()).isEqualTo(1);

        operations.trash(owner, saved.id(), 1L);
        long trashedRevision = trashRow(saved.id()).revision();
        assertThatThrownBy(() -> operations.restore(owner, saved.id(), trashedRevision - 1))
                .isInstanceOf(ApplicationFailure.RevisionConflict.class);
        assertThat(trashRow(saved.id()).revision()).isEqualTo(trashedRevision);
        assertThatThrownBy(() -> operations.detail(owner, saved.id())).isInstanceOf(ApplicationFailure.Missing.class);
    }

    @Test
    void createReplayOnTrashedApplicationIsNotFound() {
        var owner = owner();
        UUID request = UUID.randomUUID();
        var saved = operations.save(owner, input(request, "Replay trash"));
        operations.trash(owner, saved.id(), 0L);
        assertThatThrownBy(() -> operations.save(owner, input(request, "Replay trash")))
                .isInstanceOf(ApplicationFailure.Missing.class);
        assertThatThrownBy(() -> operations.save(owner, input(request, "Different")))
                .isInstanceOf(ApplicationFailure.Conflict.class);
    }

    @Test
    void missingOtherOwnerAndTrashAreHiddenFromActiveCommands() {
        var owner = owner();
        var other = owner();
        var saved = operations.save(owner, input(UUID.randomUUID(), "Hidden"));
        assertThatThrownBy(() -> operations.edit(other, saved.id(), edit(
                0L, "Example", "Hidden", null, null, null, null, Deadline.unknown())))
                .isInstanceOf(ApplicationFailure.Missing.class);
        assertThatThrownBy(() -> operations.trash(other, saved.id(), 0L))
                .isInstanceOf(ApplicationFailure.Missing.class);
        operations.trash(owner, saved.id(), 0L);
        assertThatThrownBy(() -> operations.restore(other, saved.id(), 1L))
                .isInstanceOf(ApplicationFailure.Missing.class);
        assertThatThrownBy(() -> operations.confirmSubmission(owner, saved.id(), today(), 1L))
                .isInstanceOf(ApplicationFailure.Missing.class);
    }

    @Test
    void trashListProjectsOwnerTrashedRowsWithoutBodies() {
        var owner = owner();
        var other = owner();
        var first = operations.save(owner, new ApplicationInput(
                UUID.randomUUID(), "Example", "First", "https://example.com/a",
                "Long body", "Long qualifications", "secret memo", Deadline.unknown()));
        var second = operations.save(owner, input(UUID.randomUUID(), "Second"));
        var active = operations.save(owner, input(UUID.randomUUID(), "Active"));
        var foreign = operations.save(other, input(UUID.randomUUID(), "Foreign"));
        operations.confirmSubmission(owner, second.id(), today(), 0L);
        operations.trash(owner, first.id(), 0L);
        operations.trash(owner, second.id(), 1L);
        operations.trash(other, foreign.id(), 0L);
        jdbc.update("update job_application set trashed_at=? where id=?",
                OffsetDateTime.parse("2026-12-20T00:00:00Z"), first.id());
        jdbc.update("update job_application set trashed_at=? where id=?",
                OffsetDateTime.parse("2026-12-21T00:00:00Z"), second.id());

        var page = operations.listTrash(owner, new ApplicationTrashQuery(0, 20));
        assertThat(page.totalElements()).isEqualTo(2);
        assertThat(page.items()).extracting(TrashedApplicationSummary::id).containsExactly(second.id(), first.id());
        assertThat(page.items().getFirst().submissionStatus()).isEqualTo("SUBMITTED");
        assertThat(page.items().getFirst().submittedOn()).isEqualTo(today());
        assertThat(page.items().get(1).postingTitle()).isEqualTo("First");
        assertThat(operations.listTrash(owner, new ApplicationTrashQuery(0, 1)).items())
                .extracting(TrashedApplicationSummary::id)
                .containsExactly(second.id());
        assertThat(operations.listTrash(other, new ApplicationTrashQuery(0, 20)).totalElements()).isEqualTo(1);
        assertThat(store.list(owner, 0, 20, null).items()).extracting(summary -> summary.id()).containsExactly(active.id());
    }

    @Test
    void concurrentEditsLeaveOneWinner() throws Exception {
        var owner = owner();
        var saved = operations.save(owner, input(UUID.randomUUID(), "Concurrent"));
        var results = runConcurrently(
                () -> operations.edit(owner, saved.id(), edit(
                        0L, "Example", "Left", null, null, null, null, Deadline.unknown())),
                () -> operations.edit(owner, saved.id(), edit(
                        0L, "Example", "Right", null, null, null, null, Deadline.unknown()))
        );
        assertThat(results.views()).hasSize(1);
        assertThat(results.errors()).hasSize(1);
        assertThat(results.errors().getFirst()).isInstanceOf(ApplicationFailure.RevisionConflict.class);
        var current = operations.detail(owner, saved.id());
        assertThat(current.revision()).isEqualTo(1);
        assertThat(current.postingTitle()).isIn("Left", "Right");
        assertThat(results.views().getFirst().postingTitle()).isEqualTo(current.postingTitle());
    }

    @Test
    void concurrentTrashAndRestoreKeepASingleState() throws Exception {
        var owner = owner();
        var saved = operations.save(owner, input(UUID.randomUUID(), "Race"));
        var trashResults = runTrashConcurrently(owner, saved.id(), 0L);
        assertThat(trashResults.errors()).isEmpty();
        var trashed = trashRow(saved.id());
        assertThat(trashed.revision()).isEqualTo(1);

        var restoreResults = runConcurrently(
                () -> operations.restore(owner, saved.id(), trashed.revision()),
                () -> operations.restore(owner, saved.id(), trashed.revision())
        );
        assertThat(restoreResults.errors()).isEmpty();
        assertThat(restoreResults.views()).allSatisfy(view -> assertThat(view.revision()).isEqualTo(2));
        assertThat(operations.detail(owner, saved.id()).revision()).isEqualTo(2);
    }

    private ConcurrentResult runConcurrently(Callable<ApplicationView> first, Callable<ApplicationView> second)
            throws Exception {
        try (var executor = Executors.newFixedThreadPool(2)) {
            var barrier = new CyclicBarrier(2);
            List<Callable<ApplicationView>> tasks = List.of(
                    () -> {
                        barrier.await(10, TimeUnit.SECONDS);
                        return first.call();
                    },
                    () -> {
                        barrier.await(10, TimeUnit.SECONDS);
                        return second.call();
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

    private ConcurrentTrash runTrashConcurrently(UUID owner, UUID id, long revision) throws Exception {
        try (var executor = Executors.newFixedThreadPool(2)) {
            var barrier = new CyclicBarrier(2);
            Callable<Void> task = () -> {
                barrier.await(10, TimeUnit.SECONDS);
                operations.trash(owner, id, revision);
                return null;
            };
            var errors = new ArrayList<Throwable>();
            int successes = 0;
            for (var future : executor.invokeAll(List.of(task, task))) {
                try {
                    future.get();
                    successes++;
                } catch (Exception error) {
                    errors.add(error.getCause() == null ? error : error.getCause());
                }
            }
            return new ConcurrentTrash(successes, errors);
        }
    }

    private UUID owner() {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into app_user(id) values(?)", id);
        createdOwners.add(id);
        return id;
    }

    private ApplicationInput input(UUID request, String title) {
        return new ApplicationInput(request, "Example", title, "https://example.com/job",
                "Job description", "Qualifications", null, null);
    }

    private ApplicationEditInput edit(
            long revision,
            String company,
            String title,
            String sourceUrl,
            String description,
            String qualifications,
            String memo,
            Deadline deadline
    ) {
        return new ApplicationEditInput(
                revision, company, title, sourceUrl, description, qualifications, memo, deadline);
    }

    private UUID insertQuestion(UUID owner, UUID applicationId) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into question(id, application_id, owner_id, position, prompt, limit_unit, space_policy, confirmed)
                values (?,?,?,?,?,?,?,?)
                """, id, applicationId, owner, 1, "보존 문항", "UNKNOWN", "UNKNOWN", true);
        return id;
    }

    private String fingerprint(UUID id) {
        return jdbc.queryForObject("select registration_fingerprint from job_application where id=?", String.class, id);
    }

    private UUID requestId(UUID id) {
        return jdbc.queryForObject("select request_id from job_application where id=?", UUID.class, id);
    }

    private OffsetDateTime createdAt(UUID id) {
        return jdbc.queryForObject("select created_at from job_application where id=?", OffsetDateTime.class, id);
    }

    private long preparationRevision(UUID id) {
        Long value = jdbc.queryForObject("select preparation_revision from job_application where id=?", Long.class, id);
        return value == null ? 0L : value;
    }

    private TrashRow trashRow(UUID id) {
        return jdbc.queryForObject(
                "select revision, trashed_at, updated_at from job_application where id=?",
                (row, index) -> new TrashRow(
                        row.getLong("revision"),
                        row.getObject("trashed_at", OffsetDateTime.class),
                        row.getObject("updated_at", OffsetDateTime.class)),
                id);
    }

    private static LocalDate today() {
        return LocalDate.now(SEOUL);
    }

    private record ConcurrentResult(List<ApplicationView> views, List<Throwable> errors) {
    }

    private record ConcurrentTrash(int successes, List<Throwable> errors) {
    }

    private record TrashRow(long revision, OffsetDateTime trashedAt, OffsetDateTime updatedAt) {
    }
}
