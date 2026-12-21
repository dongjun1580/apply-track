package com.applytrack.progress.adapter;

import com.applytrack.progress.application.CreateStageInput;
import com.applytrack.progress.application.ProgressFailure;
import com.applytrack.progress.application.ProgressOperations;
import com.applytrack.progress.application.StageView;
import com.applytrack.progress.application.UpdateProgressInput;
import com.applytrack.progress.application.UpdateStageInput;
import java.time.OffsetDateTime;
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
class ProgressPersistenceTests {
    @Autowired ProgressOperations progress;
    @Autowired JdbcTemplate jdbc;

    private final List<UUID> createdOwners = new ArrayList<>();

    @AfterEach
    void cleanup() {
        for (UUID owner : createdOwners) {
            jdbc.update("delete from application_stage where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void preparingApplicationAllowsReadsAndRejectsNewWrites() {
        var owner = owner();
        var application = preparingApplication(owner);
        var before = parentStamp(application);

        var view = progress.getProgress(owner, application);
        assertThat(view.submissionStatus()).isEqualTo("PREPARING");
        assertThat(view.overallStatus()).isEqualTo("IN_PROGRESS");
        assertThat(view.revision()).isZero();
        assertThat(view.updatedAt()).isNull();
        assertThat(progress.listStages(owner, application, 0, 20).totalElements()).isZero();

        var sameOverall = progress.updateOverall(owner, application, new UpdateProgressInput(9L, "IN_PROGRESS"));
        assertThat(sameOverall.revision()).isZero();
        assertThat(sameOverall.updatedAt()).isNull();
        assertThatThrownBy(() -> progress.updateOverall(owner, application, new UpdateProgressInput(0L, "FINAL_PASSED")))
                .isInstanceOf(ProgressFailure.NotSubmitted.class);
        assertThatThrownBy(() -> progress.createStage(
                owner, application, new CreateStageInput(UUID.randomUUID(), "INTERVIEW", "1차 면접", "UNKNOWN")))
                .isInstanceOf(ProgressFailure.NotSubmitted.class);
        assertThat(parentStamp(application)).isEqualTo(before);
        assertThat(progress.getProgress(owner, application).overallStatus()).isEqualTo("IN_PROGRESS");
    }

    @Test
    void overallStatusAndStageResultsStayIndependentAndKeepParentStamp() {
        var owner = owner();
        var application = submittedApplication(owner);
        var before = parentStamp(application);

        var created = progress.createStage(
                owner, application, new CreateStageInput(UUID.randomUUID(), "DOCUMENT", "서류", "UNKNOWN"));
        var passed = progress.updateStage(
                owner, application, created.id(), new UpdateStageInput(0L, "DOCUMENT", "서류", "PASSED"));
        assertThat(passed.result()).isEqualTo("PASSED");
        assertThat(passed.revision()).isEqualTo(1);
        assertThat(progress.getProgress(owner, application).overallStatus()).isEqualTo("IN_PROGRESS");

        var overall = progress.updateOverall(owner, application, new UpdateProgressInput(0L, "FINAL_FAILED"));
        assertThat(overall.overallStatus()).isEqualTo("FINAL_FAILED");
        assertThat(overall.revision()).isEqualTo(1);
        assertThat(overall.updatedAt()).isNotNull();
        assertThat(progress.listStages(owner, application, 0, 20).items()).singleElement()
                .extracting(StageView::result).isEqualTo("PASSED");
        assertThat(parentStamp(application)).isEqualTo(before);

        var corrected = progress.updateOverall(owner, application, new UpdateProgressInput(1L, "IN_PROGRESS"));
        assertThat(corrected.overallStatus()).isEqualTo("IN_PROGRESS");
        assertThat(corrected.revision()).isEqualTo(2);
        var replayed = progress.updateOverall(owner, application, new UpdateProgressInput(0L, "IN_PROGRESS"));
        assertThat(replayed.revision()).isEqualTo(2);
        assertThat(replayed.updatedAt()).isEqualTo(corrected.updatedAt());
        assertThat(parentStamp(application)).isEqualTo(before);
    }

    @Test
    void repeatedKindsAppendAfterHiddenMaxAndReplayReturnsCurrentEvenEditedOrHidden() {
        var owner = owner();
        var application = submittedApplication(owner);
        var request = UUID.randomUUID();
        var first = progress.createStage(
                owner, application, new CreateStageInput(request, "INTERVIEW", "  1차 면접  ", "UNKNOWN"));
        var second = progress.createStage(
                owner, application, new CreateStageInput(UUID.randomUUID(), "INTERVIEW", "2차 면접", "UNKNOWN"));
        assertThat(first.position()).isEqualTo(1);
        assertThat(first.title()).isEqualTo("1차 면접");
        assertThat(second.position()).isEqualTo(2);

        var edited = progress.updateStage(
                owner, application, first.id(), new UpdateStageInput(0L, "INTERVIEW", "1차 면접 수정", "PASSED"));
        var replayed = progress.createStage(
                owner, application, new CreateStageInput(request, "INTERVIEW", "1차 면접", "UNKNOWN"));
        assertThat(replayed.id()).isEqualTo(first.id());
        assertThat(replayed.title()).isEqualTo("1차 면접 수정");
        assertThat(replayed.result()).isEqualTo("PASSED");
        assertThat(replayed.revision()).isEqualTo(edited.revision());

        progress.hideStage(owner, application, first.id(), edited.revision());
        var hiddenReplay = progress.createStage(
                owner, application, new CreateStageInput(request, "INTERVIEW", "1차 면접", "UNKNOWN"));
        assertThat(hiddenReplay.id()).isEqualTo(first.id());
        assertThat(hiddenReplay.hiddenAt()).isNotNull();
        assertThat(progress.listStages(owner, application, 0, 20).items()).extracting(StageView::id)
                .containsExactly(second.id());

        var third = progress.createStage(
                owner, application, new CreateStageInput(UUID.randomUUID(), "INTERVIEW", "3차 면접", "UNKNOWN"));
        assertThat(third.position()).isEqualTo(3);
        assertThatThrownBy(() -> progress.createStage(
                owner, application, new CreateStageInput(request, "INTERVIEW", "다른 제목", "UNKNOWN")))
                .isInstanceOf(ProgressFailure.RequestConflict.class);
        assertThatThrownBy(() -> progress.updateStage(
                owner, application, first.id(), new UpdateStageInput(0L, "INTERVIEW", "다시", "FAILED")))
                .isInstanceOf(ProgressFailure.MissingStage.class);
        progress.hideStage(owner, application, first.id(), 0L);
    }

    @Test
    void sameStageContentReplayIgnoresStaleRevisionAndActualChangeRequiresExactRevision() {
        var owner = owner();
        var application = submittedApplication(owner);
        var created = progress.createStage(
                owner, application, new CreateStageInput(UUID.randomUUID(), "TEST", "코딩테스트", "UNKNOWN"));
        var saved = progress.updateStage(
                owner, application, created.id(), new UpdateStageInput(0L, "TEST", "코딩테스트", "FAILED"));

        var replayed = progress.updateStage(
                owner, application, created.id(), new UpdateStageInput(0L, "TEST", "코딩테스트", "FAILED"));
        assertThat(replayed.revision()).isEqualTo(saved.revision());
        assertThat(replayed.updatedAt()).isEqualTo(saved.updatedAt());
        assertThatThrownBy(() -> progress.updateStage(
                owner, application, created.id(), new UpdateStageInput(0L, "TEST", "코딩테스트", "PASSED")))
                .isInstanceOf(ProgressFailure.RevisionConflict.class);
        assertThat(progress.listStages(owner, application, 0, 20).items().getFirst().result()).isEqualTo("FAILED");
    }

    @Test
    void ownershipTrashAndForeignApplicationHideProgressAndStages() {
        var owner = owner();
        var other = owner();
        var application = submittedApplication(owner);
        var sibling = submittedApplication(owner);
        var created = progress.createStage(
                owner, application, new CreateStageInput(UUID.randomUUID(), "OTHER", "과제", "UNKNOWN"));
        var trashed = submittedApplication(owner);
        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", trashed);

        assertThatThrownBy(() -> progress.getProgress(other, application))
                .isInstanceOf(ProgressFailure.MissingApplication.class);
        assertThatThrownBy(() -> progress.listStages(other, application, 0, 20))
                .isInstanceOf(ProgressFailure.MissingApplication.class);
        assertThatThrownBy(() -> progress.updateStage(
                owner, sibling, created.id(), new UpdateStageInput(0L, "OTHER", "과제", "PASSED")))
                .isInstanceOf(ProgressFailure.MissingStage.class);
        assertThatThrownBy(() -> progress.hideStage(owner, sibling, created.id(), 0L))
                .isInstanceOf(ProgressFailure.MissingStage.class);
        assertThatThrownBy(() -> progress.getProgress(owner, trashed))
                .isInstanceOf(ProgressFailure.MissingApplication.class);
        assertThatThrownBy(() -> progress.createStage(
                owner, trashed, new CreateStageInput(UUID.randomUUID(), "OTHER", "과제", "UNKNOWN")))
                .isInstanceOf(ProgressFailure.MissingApplication.class);
        assertThat(progress.listStages(owner, application, 0, 20).items()).hasSize(1);
    }

    @Test
    void listPaginatesActiveStagesByPositionThenIdAndRejectsInvalidPages() {
        var owner = owner();
        var application = submittedApplication(owner);
        var first = progress.createStage(
                owner, application, new CreateStageInput(UUID.randomUUID(), "RECEIPT", "접수", "PASSED"));
        var hidden = progress.createStage(
                owner, application, new CreateStageInput(UUID.randomUUID(), "DOCUMENT", "서류", "UNKNOWN"));
        var third = progress.createStage(
                owner, application, new CreateStageInput(UUID.randomUUID(), "TEST", "시험", "UNKNOWN"));
        progress.hideStage(owner, application, hidden.id(), 0L);

        var page = progress.listStages(owner, application, 0, 1);
        assertThat(page.totalElements()).isEqualTo(2);
        assertThat(page.totalPages()).isEqualTo(2);
        assertThat(page.items()).extracting(StageView::id).containsExactly(first.id());
        assertThat(progress.listStages(owner, application, 1, 1).items()).extracting(StageView::id)
                .containsExactly(third.id());
        assertThatThrownBy(() -> progress.listStages(owner, application, -1, 20))
                .isInstanceOf(ProgressFailure.InvalidStage.class);
        assertThatThrownBy(() -> progress.listStages(owner, application, 0, 101))
                .isInstanceOf(ProgressFailure.InvalidStage.class);
    }

    @Test
    void positionOverflowIsRejectedWithoutLeavingAPartialRow() {
        var owner = owner();
        var application = submittedApplication(owner);
        jdbc.update("""
                insert into application_stage(
                    id, application_id, owner_id, request_id, creation_fingerprint,
                    kind, title, result, position, revision)
                values (?, ?, ?, ?, ?, 'OTHER', '끝', 'UNKNOWN', ?, 0)
                """,
                UUID.randomUUID(),
                application,
                owner,
                UUID.randomUUID(),
                "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
                Integer.MAX_VALUE
        );

        assertThatThrownBy(() -> progress.createStage(
                owner, application, new CreateStageInput(UUID.randomUUID(), "OTHER", "다음", "UNKNOWN")))
                .isInstanceOf(ProgressFailure.InvalidStage.class);
        assertThat(jdbc.queryForObject(
                "select count(*) from application_stage where application_id=?",
                Integer.class,
                application)).isEqualTo(1);
    }

    @Test
    void concurrentCreatesAndOverallUpdatesKeepOneWinner() throws Exception {
        var owner = owner();
        var application = submittedApplication(owner);
        var sameKey = UUID.randomUUID();

        var same = runConcurrently(
                () -> progress.createStage(
                        owner, application, new CreateStageInput(sameKey, "INTERVIEW", "면접", "UNKNOWN")),
                () -> progress.createStage(
                        owner, application, new CreateStageInput(sameKey, "INTERVIEW", "면접", "UNKNOWN"))
        );
        assertThat(same.errors()).isEmpty();
        assertThat(same.values()).hasSize(2);
        assertThat(same.values().get(0).id()).isEqualTo(same.values().get(1).id());
        assertThat(jdbc.queryForObject(
                "select count(*) from application_stage where application_id=? and request_id=?",
                Integer.class, application, sameKey)).isEqualTo(1);

        var different = runConcurrently(
                () -> progress.createStage(
                        owner, application, new CreateStageInput(UUID.randomUUID(), "TEST", "시험A", "UNKNOWN")),
                () -> progress.createStage(
                        owner, application, new CreateStageInput(UUID.randomUUID(), "TEST", "시험B", "UNKNOWN"))
        );
        assertThat(different.errors()).isEmpty();
        assertThat(different.values()).extracting(StageView::id).doesNotHaveDuplicates();
        assertThat(different.values()).extracting(StageView::position).doesNotHaveDuplicates();

        var stageId = same.values().getFirst().id();
        var stageRace = runConcurrently(
                () -> progress.updateStage(
                        owner, application, stageId, new UpdateStageInput(0L, "INTERVIEW", "면접", "PASSED")),
                () -> progress.updateStage(
                        owner, application, stageId, new UpdateStageInput(0L, "INTERVIEW", "면접", "FAILED"))
        );
        assertThat(stageRace.values()).hasSize(1);
        assertThat(stageRace.errors()).hasSize(1);
        assertThat(stageRace.errors().getFirst()).isInstanceOf(ProgressFailure.RevisionConflict.class);
        assertThat(progress.listStages(owner, application, 0, 20).items().stream()
                .filter(item -> item.id().equals(stageId))
                .findFirst()
                .orElseThrow()
                .revision()).isEqualTo(1);

        var overall = runConcurrently(
                () -> progress.updateOverall(owner, application, new UpdateProgressInput(0L, "FINAL_PASSED")),
                () -> progress.updateOverall(owner, application, new UpdateProgressInput(0L, "WITHDRAWN"))
        );
        assertThat(overall.values()).hasSize(1);
        assertThat(overall.errors()).hasSize(1);
        assertThat(overall.errors().getFirst()).isInstanceOf(ProgressFailure.RevisionConflict.class);
        assertThat(progress.getProgress(owner, application).revision()).isEqualTo(1);
        assertThat(progress.getProgress(owner, application).overallStatus()).isIn("FINAL_PASSED", "WITHDRAWN");
    }

    private UUID owner() {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into app_user(id) values (?)", id);
        createdOwners.add(id);
        return id;
    }

    private UUID preparingApplication(UUID owner) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into job_application(id, owner_id, request_id, company_name, posting_title, deadline_kind, submission_status)
                values (?, ?, ?, 'Example', 'Backend', 'UNKNOWN', 'PREPARING')
                """, id, owner, UUID.randomUUID());
        return id;
    }

    private UUID submittedApplication(UUID owner) {
        UUID id = preparingApplication(owner);
        jdbc.update("""
                update job_application
                set submission_status='SUBMITTED', submitted_on=current_date,
                    submitted_company_name=company_name, submitted_posting_title=posting_title, revision=revision+1
                where id=?
                """, id);
        return id;
    }

    private ParentStamp parentStamp(UUID application) {
        return jdbc.queryForObject("""
                select revision, preparation_revision, updated_at, submission_status,
                       submitted_company_name, submitted_posting_title, company_name, posting_title
                from job_application where id=?
                """, (row, index) -> new ParentStamp(
                row.getLong("revision"),
                row.getLong("preparation_revision"),
                row.getObject("updated_at", OffsetDateTime.class),
                row.getString("submission_status"),
                row.getString("submitted_company_name"),
                row.getString("submitted_posting_title"),
                row.getString("company_name"),
                row.getString("posting_title")
        ), application);
    }

    private <T> ConcurrentResult<T> runConcurrently(Callable<T> first, Callable<T> second) throws Exception {
        try (var executor = Executors.newFixedThreadPool(2)) {
            var barrier = new CyclicBarrier(2);
            List<Callable<T>> tasks = List.of(
                    () -> {
                        barrier.await(10, TimeUnit.SECONDS);
                        return first.call();
                    },
                    () -> {
                        barrier.await(10, TimeUnit.SECONDS);
                        return second.call();
                    }
            );
            var values = new ArrayList<T>();
            var errors = new ArrayList<Throwable>();
            for (var future : executor.invokeAll(tasks)) {
                try {
                    values.add(future.get());
                } catch (Exception error) {
                    errors.add(error.getCause() == null ? error : error.getCause());
                }
            }
            return new ConcurrentResult<>(values, errors);
        }
    }

    private record ParentStamp(
            long revision,
            long preparationRevision,
            OffsetDateTime updatedAt,
            String submissionStatus,
            String submittedCompanyName,
            String submittedPostingTitle,
            String companyName,
            String postingTitle
    ) {
    }

    private record ConcurrentResult<T>(List<T> values, List<Throwable> errors) {
    }
}
