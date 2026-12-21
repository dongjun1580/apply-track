package com.applytrack.planning.adapter;

import com.applytrack.planning.application.CreateScheduleInput;
import com.applytrack.planning.application.CreateTaskInput;
import com.applytrack.planning.application.PlanningFailure;
import com.applytrack.planning.application.PlanningOperations;
import com.applytrack.planning.application.PlanningService;
import com.applytrack.planning.application.PlanningStore;
import com.applytrack.planning.application.ScheduleView;
import com.applytrack.planning.application.TaskView;
import com.applytrack.planning.application.UpcomingScheduleView;
import com.applytrack.planning.application.UpdateScheduleInput;
import com.applytrack.planning.application.UpdateTaskInput;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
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
class PlanningPersistenceTests {
    private static final String START = "2026-12-22T18:00:00.123456789+09:00";
    private static final Instant UPCOMING_NOW = Instant.parse("2026-12-21T09:00:00.123456Z");

    @Autowired PlanningOperations planning;
    @Autowired PlanningStore store;
    @Autowired JdbcTemplate jdbc;

    private final List<UUID> createdOwners = new ArrayList<>();

    @AfterEach
    void cleanup() {
        for (UUID owner : createdOwners) {
            jdbc.update("delete from application_schedule where owner_id=?", owner);
            jdbc.update("delete from review_task where owner_id=?", owner);
            jdbc.update("delete from application_stage where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void preparingAllowsTaskWritesAndReadsWhileScheduleWritesRequireSubmitted() {
        var owner = owner();
        var application = preparingApplication(owner);
        var before = parentStamp(application);

        var task = planning.createTask(
                owner, application, new CreateTaskInput(UUID.randomUUID(), "  준비 확인  ", null, null, "OPEN"));
        assertThat(task.title()).isEqualTo("준비 확인");
        assertThat(task.linkUrl()).isEmpty();
        assertThat(task.notes()).isEmpty();
        assertThat(planning.listTasks(owner, application, 0, 20).items()).extracting(TaskView::id)
                .containsExactly(task.id());
        assertThat(planning.listSchedules(owner, application, 0, 20).totalElements()).isZero();

        assertThatThrownBy(() -> planning.createSchedule(owner, application, scheduleInput(null, "면접", "PLANNED")))
                .isInstanceOf(PlanningFailure.NotSubmitted.class);
        assertThat(parentStamp(application)).isEqualTo(before);
    }

    @Test
    void scheduleFieldsTimesAndCompletedTransitionsStayIndependentOfParentAndStage() {
        var owner = owner();
        var application = submittedApplication(owner);
        var stage = stage(owner, application, "1차 면접");
        var before = parentStamp(application);
        var stageBefore = stageStamp(stage);

        var created = planning.createSchedule(owner, application, new CreateScheduleInput(
                UUID.randomUUID(),
                stage,
                "  1차 면접  ",
                START,
                "Asia/Seoul",
                "  본사  ",
                "https://meet.example.test/room",
                "  신분증  ",
                null,
                "PLANNED"
        ));
        assertThat(created.title()).isEqualTo("1차 면접");
        assertThat(created.startsAt().toInstant()).isEqualTo(Instant.parse("2026-12-22T09:00:00.123456Z"));
        assertThat(created.location()).isEqualTo("본사");
        assertThat(created.materials()).isEqualTo("신분증");
        assertThat(created.notes()).isEmpty();
        assertThat(created.stageId()).isEqualTo(stage);
        assertThat(created.stageTitle()).isEqualTo("1차 면접");
        assertThat(created.stageHidden()).isFalse();
        assertThat(created.completedAt()).isNull();
        assertThat(created.revision()).isZero();

        var completed = planning.updateSchedule(owner, application, created.id(), updateOf(created, "COMPLETED"));
        assertThat(completed.status()).isEqualTo("COMPLETED");
        assertThat(completed.completedAt()).isNotNull();
        assertThat(completed.completedAt().getNano() % 1000).isZero();
        assertThat(completed.revision()).isEqualTo(1);

        var stillCompleted = planning.updateSchedule(
                owner, application, created.id(),
                new UpdateScheduleInput(
                        1L, stage, "1차 면접 수정", START, "Asia/Seoul",
                        "본사", "https://meet.example.test/room", "신분증", "", "COMPLETED"));
        assertThat(stillCompleted.completedAt()).isEqualTo(completed.completedAt());
        assertThat(stillCompleted.title()).isEqualTo("1차 면접 수정");

        var reopened = planning.updateSchedule(
                owner, application, created.id(),
                new UpdateScheduleInput(
                        stillCompleted.revision(), stage, "1차 면접 수정", START, "Asia/Seoul",
                        "본사", "https://meet.example.test/room", "신분증", "", "PLANNED"));
        assertThat(reopened.status()).isEqualTo("PLANNED");
        assertThat(reopened.completedAt()).isNull();

        var replayed = planning.updateSchedule(
                owner, application, created.id(),
                new UpdateScheduleInput(
                        0L, stage, "1차 면접 수정", START, "Asia/Seoul",
                        "본사", "https://meet.example.test/room", "신분증", "", "PLANNED"));
        assertThat(replayed.revision()).isEqualTo(reopened.revision());
        assertThat(replayed.updatedAt()).isEqualTo(reopened.updatedAt());

        var task = planning.createTask(
                owner, application, new CreateTaskInput(UUID.randomUUID(), "결과 확인", "https://example.test/result", "", "COMPLETED"));
        assertThat(task.completedAt()).isNotNull();
        var taskEdited = planning.updateTask(
                owner, application, task.id(),
                new UpdateTaskInput(0L, "결과 확인 수정", "https://example.test/result", "", "COMPLETED"));
        assertThat(taskEdited.completedAt()).isEqualTo(task.completedAt());
        var taskOpened = planning.updateTask(
                owner, application, task.id(),
                new UpdateTaskInput(taskEdited.revision(), "결과 확인 수정", "https://example.test/result", "", "OPEN"));
        assertThat(taskOpened.completedAt()).isNull();

        assertThat(parentStamp(application)).isEqualTo(before);
        assertThat(stageStamp(stage)).isEqualTo(stageBefore);
        assertThat(jdbc.queryForObject(
                "select result from application_stage where id=?", String.class, stage)).isEqualTo("UNKNOWN");
        assertThat(jdbc.queryForObject(
                "select overall_status from job_application where id=?", String.class, application))
                .isEqualTo("IN_PROGRESS");
    }

    @Test
    void hiddenStageIsPreservedUntilStageIdChangesAndReplayIgnoresCurrentStageAndStatus() {
        var owner = owner();
        var application = submittedApplication(owner);
        var stage = stage(owner, application, "1차 면접");
        var otherStage = stage(owner, application, "2차 면접");
        var request = UUID.randomUUID();
        var created = planning.createSchedule(owner, application, new CreateScheduleInput(
                request, stage, "면접", START, "Asia/Seoul", "", "", "", "", "PLANNED"));

        jdbc.update("update application_stage set hidden_at=current_timestamp, revision=revision+1 where id=?", stage);
        var listed = planning.listSchedules(owner, application, 0, 20).items().getFirst();
        assertThat(listed.stageId()).isEqualTo(stage);
        assertThat(listed.stageTitle()).isEqualTo("1차 면접");
        assertThat(listed.stageHidden()).isTrue();

        var kept = planning.updateSchedule(owner, application, created.id(), new UpdateScheduleInput(
                0L, stage, "면접 유지", START, "Asia/Seoul", "", "", "", "", "PLANNED"));
        assertThat(kept.stageId()).isEqualTo(stage);
        assertThat(kept.stageHidden()).isTrue();

        jdbc.update("update application_stage set hidden_at=current_timestamp where id=?", otherStage);
        assertThatThrownBy(() -> planning.updateSchedule(owner, application, created.id(), new UpdateScheduleInput(
                kept.revision(), otherStage, "면접 변경", START, "Asia/Seoul", "", "", "", "", "PLANNED")))
                .isInstanceOf(PlanningFailure.MissingStage.class);
        jdbc.update("update application_stage set hidden_at=null where id=?", otherStage);
        var moved = planning.updateSchedule(owner, application, created.id(), new UpdateScheduleInput(
                kept.revision(), otherStage, "면접 변경", START, "Asia/Seoul", "", "", "", "", "PLANNED"));
        assertThat(moved.stageId()).isEqualTo(otherStage);
        assertThat(moved.stageHidden()).isFalse();
        assertThatThrownBy(() -> planning.createSchedule(owner, application, new CreateScheduleInput(
                UUID.randomUUID(), stage, "숨긴 전형", START, "Asia/Seoul", "", "", "", "", "PLANNED")))
                .isInstanceOf(PlanningFailure.MissingStage.class);

        var edited = planning.updateSchedule(owner, application, created.id(), new UpdateScheduleInput(
                moved.revision(), null, "연결 해제", START, "Asia/Seoul", "", "", "", "", "CANCELLED"));
        var replayed = planning.createSchedule(owner, application, new CreateScheduleInput(
                request, stage, "면접", START, "Asia/Seoul", "", "", "", "", "PLANNED"));
        assertThat(replayed.id()).isEqualTo(created.id());
        assertThat(replayed.title()).isEqualTo("연결 해제");
        assertThat(replayed.stageId()).isNull();
        assertThat(replayed.status()).isEqualTo("CANCELLED");
        assertThat(replayed.revision()).isEqualTo(edited.revision());

        planning.hideSchedule(owner, application, created.id(), edited.revision());
        var hiddenReplay = planning.createSchedule(owner, application, new CreateScheduleInput(
                request, stage, "면접", START, "Asia/Seoul", "", "", "", "", "PLANNED"));
        assertThat(hiddenReplay.id()).isEqualTo(created.id());
        assertThat(hiddenReplay.hiddenAt()).isNotNull();
        assertThatThrownBy(() -> planning.createSchedule(owner, application, new CreateScheduleInput(
                request, stage, "다른 면접", START, "Asia/Seoul", "", "", "", "", "PLANNED")))
                .isInstanceOf(PlanningFailure.RequestConflict.class);
        planning.hideSchedule(owner, application, created.id(), 0L);
        assertThatThrownBy(() -> planning.updateSchedule(owner, application, created.id(), new UpdateScheduleInput(
                0L, null, "다시", START, "Asia/Seoul", "", "", "", "", "PLANNED")))
                .isInstanceOf(PlanningFailure.MissingSchedule.class);
    }

    @Test
    void ownershipTrashSiblingAndPaginationFollowTheSameParent() {
        var owner = owner();
        var other = owner();
        var application = submittedApplication(owner);
        var sibling = submittedApplication(owner);
        var first = planning.createSchedule(owner, application, scheduleInput(null, "빠른 일정", "PLANNED",
                "2026-12-22T10:00:00Z"));
        var hidden = planning.createSchedule(owner, application, scheduleInput(null, "숨길 일정", "PLANNED",
                "2026-12-22T11:00:00Z"));
        var third = planning.createSchedule(owner, application, scheduleInput(null, "늦은 일정", "PLANNED",
                "2026-12-22T12:00:00Z"));
        planning.hideSchedule(owner, application, hidden.id(), 0L);
        var taskRequest = UUID.randomUUID();
        var task = planning.createTask(
                owner, application, new CreateTaskInput(taskRequest, "할 일", "", "", "OPEN"));
        var taskReplay = planning.createTask(
                owner, application, new CreateTaskInput(taskRequest, "할 일", "", "", "OPEN"));
        assertThat(taskReplay.id()).isEqualTo(task.id());
        assertThatThrownBy(() -> planning.createTask(
                owner, application, new CreateTaskInput(taskRequest, "다른 할 일", "", "", "OPEN")))
                .isInstanceOf(PlanningFailure.RequestConflict.class);
        var trashed = submittedApplication(owner);
        var trashedSchedule = planning.createSchedule(owner, trashed, scheduleInput(null, "휴지통 일정", "PLANNED"));
        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", trashed);

        var page = planning.listSchedules(owner, application, 0, 1);
        assertThat(page.totalElements()).isEqualTo(2);
        assertThat(page.totalPages()).isEqualTo(2);
        assertThat(page.items()).extracting(ScheduleView::id).containsExactly(first.id());
        assertThat(planning.listSchedules(owner, application, 1, 1).items()).extracting(ScheduleView::id)
                .containsExactly(third.id());

        assertThatThrownBy(() -> planning.listSchedules(other, application, 0, 20))
                .isInstanceOf(PlanningFailure.MissingApplication.class);
        assertThatThrownBy(() -> planning.updateSchedule(
                owner, sibling, first.id(), updateOf(first, "COMPLETED")))
                .isInstanceOf(PlanningFailure.MissingSchedule.class);
        assertThatThrownBy(() -> planning.updateTask(
                owner, sibling, task.id(), new UpdateTaskInput(0L, "할 일", "", "", "COMPLETED")))
                .isInstanceOf(PlanningFailure.MissingTask.class);
        assertThatThrownBy(() -> planning.listSchedules(owner, trashed, 0, 20))
                .isInstanceOf(PlanningFailure.MissingApplication.class);
        assertThatThrownBy(() -> planning.createSchedule(
                owner, trashed, scheduleInput(null, "휴지통", "PLANNED")))
                .isInstanceOf(PlanningFailure.MissingApplication.class);

        jdbc.update("update job_application set trashed_at=null where id=?", trashed);
        assertThat(planning.listSchedules(owner, trashed, 0, 20).items()).extracting(ScheduleView::id)
                .containsExactly(trashedSchedule.id());
    }

    @Test
    void upcomingIncludesBoundaryHiddenStageAndActiveOwnerRowsOnly() {
        var owner = owner();
        var other = owner();
        var application = submittedApplication(owner);
        var stage = stage(owner, application, "숨길 전형");
        var clock = Clock.fixed(UPCOMING_NOW, ZoneOffset.UTC);
        var fixed = new PlanningService(store, clock);
        var asOf = OffsetDateTime.ofInstant(UPCOMING_NOW, ZoneOffset.UTC);

        var boundary = planning.createSchedule(owner, application, scheduleInput(
                stage, "경계", "PLANNED", asOf.toString()));
        var later = planning.createSchedule(owner, application, scheduleInput(
                null, "이후", "PLANNED", asOf.plusMinutes(10).toString()));
        planning.createSchedule(owner, application, scheduleInput(
                null, "이전", "PLANNED", asOf.minusMinutes(1).toString()));
        var completed = planning.createSchedule(owner, application, scheduleInput(
                null, "완료", "COMPLETED", asOf.plusMinutes(20).toString()));
        var hidden = planning.createSchedule(owner, application, scheduleInput(
                null, "숨김", "PLANNED", asOf.plusMinutes(30).toString()));
        planning.hideSchedule(owner, application, hidden.id(), 0L);
        var trashedApp = submittedApplication(owner);
        planning.createSchedule(owner, trashedApp, scheduleInput(
                null, "휴지통", "PLANNED", asOf.plusMinutes(40).toString()));
        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", trashedApp);
        planning.createSchedule(other, submittedApplication(other), scheduleInput(
                null, "타인", "PLANNED", asOf.plusMinutes(5).toString()));
        jdbc.update("update application_stage set hidden_at=current_timestamp where id=?", stage);

        var upcoming = fixed.upcoming(owner, 5);
        assertThat(upcoming.asOf().toInstant()).isEqualTo(UPCOMING_NOW);
        assertThat(upcoming.items()).extracting(UpcomingScheduleView::id)
                .containsExactly(boundary.id(), later.id());
        assertThat(upcoming.items().getFirst().stageHidden()).isTrue();
        assertThat(upcoming.items().getFirst().stageTitle()).isEqualTo("숨길 전형");
        assertThat(upcoming.items().getFirst().companyName()).isEqualTo("Example");
        assertThat(upcoming.items().getFirst().jobTitle()).isEqualTo("Backend");
        assertThat(upcoming.items()).extracting(UpcomingScheduleView::id).doesNotContain(completed.id(), hidden.id());
        assertThat(fixed.upcoming(owner, 1).items()).extracting(UpcomingScheduleView::id)
                .containsExactly(boundary.id());
    }

    @Test
    void concurrentCreatesAndRevisionOverflowKeepOneWinner() throws Exception {
        var owner = owner();
        var application = submittedApplication(owner);
        var sameKey = UUID.randomUUID();

        var same = runConcurrently(
                () -> planning.createSchedule(owner, application, new CreateScheduleInput(
                        sameKey, null, "면접", START, "Asia/Seoul", "", "", "", "", "PLANNED")),
                () -> planning.createSchedule(owner, application, new CreateScheduleInput(
                        sameKey, null, "면접", START, "Asia/Seoul", "", "", "", "", "PLANNED"))
        );
        assertThat(same.errors()).isEmpty();
        assertThat(same.values()).hasSize(2);
        assertThat(same.values().get(0).id()).isEqualTo(same.values().get(1).id());

        var created = same.values().getFirst();
        var race = runConcurrently(
                () -> planning.updateSchedule(owner, application, created.id(), updateOf(created, "COMPLETED")),
                () -> planning.updateSchedule(owner, application, created.id(), updateOf(created, "CANCELLED"))
        );
        assertThat(race.values()).hasSize(1);
        assertThat(race.errors()).hasSize(1);
        assertThat(race.errors().getFirst()).isInstanceOf(PlanningFailure.RevisionConflict.class);

        jdbc.update("update application_schedule set revision=? where id=?", Long.MAX_VALUE, created.id());
        var current = planning.listSchedules(owner, application, 0, 20).items().stream()
                .filter(item -> item.id().equals(created.id()))
                .findFirst()
                .orElseThrow();
        assertThatThrownBy(() -> planning.updateSchedule(
                owner, application, created.id(),
                new UpdateScheduleInput(
                        Long.MAX_VALUE, null, "오버플로", START, "Asia/Seoul",
                        "", "", "", "", current.status())))
                .isInstanceOf(PlanningFailure.RevisionConflict.class);
        assertThat(jdbc.queryForObject(
                "select title from application_schedule where id=?", String.class, created.id()))
                .isEqualTo(current.title());
        assertThat(jdbc.queryForObject(
                "select revision from application_schedule where id=?", Long.class, created.id()))
                .isEqualTo(Long.MAX_VALUE);
    }

    private CreateScheduleInput scheduleInput(UUID stageId, String title, String status) {
        return scheduleInput(stageId, title, status, START);
    }

    private CreateScheduleInput scheduleInput(UUID stageId, String title, String status, String startsAt) {
        return new CreateScheduleInput(
                UUID.randomUUID(), stageId, title, startsAt, "Asia/Seoul", "", "", "", "", status);
    }

    private static UpdateScheduleInput updateOf(ScheduleView view, String status) {
        return new UpdateScheduleInput(
                view.revision(),
                view.stageId(),
                view.title(),
                view.startsAt().toString(),
                view.timeZone(),
                view.location(),
                view.joinUrl(),
                view.materials(),
                view.notes(),
                status
        );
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

    private UUID stage(UUID owner, UUID application, String title) {
        UUID id = UUID.randomUUID();
        Integer max = jdbc.queryForObject(
                "select max(position) from application_stage where application_id=?", Integer.class, application);
        int position = max == null ? 1 : max + 1;
        jdbc.update("""
                insert into application_stage(
                    id, application_id, owner_id, request_id, creation_fingerprint,
                    kind, title, result, position, revision)
                values (?, ?, ?, ?, ?, 'INTERVIEW', ?, 'UNKNOWN', ?, 0)
                """,
                id,
                application,
                owner,
                UUID.randomUUID(),
                "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa",
                title,
                position
        );
        return id;
    }

    private ParentStamp parentStamp(UUID application) {
        return jdbc.queryForObject("""
                select revision, preparation_revision, overall_revision, updated_at, overall_updated_at,
                       submission_status, submitted_company_name, submitted_posting_title, company_name, posting_title
                from job_application where id=?
                """, (row, index) -> new ParentStamp(
                row.getLong("revision"),
                row.getLong("preparation_revision"),
                row.getLong("overall_revision"),
                row.getObject("updated_at", OffsetDateTime.class),
                row.getObject("overall_updated_at", OffsetDateTime.class),
                row.getString("submission_status"),
                row.getString("submitted_company_name"),
                row.getString("submitted_posting_title"),
                row.getString("company_name"),
                row.getString("posting_title")
        ), application);
    }

    private StageStamp stageStamp(UUID stageId) {
        return jdbc.queryForObject("""
                select revision, updated_at, result, hidden_at, title
                from application_stage where id=?
                """, (row, index) -> new StageStamp(
                row.getLong("revision"),
                row.getObject("updated_at", OffsetDateTime.class),
                row.getString("result"),
                row.getObject("hidden_at", OffsetDateTime.class),
                row.getString("title")
        ), stageId);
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
            long overallRevision,
            OffsetDateTime updatedAt,
            OffsetDateTime overallUpdatedAt,
            String submissionStatus,
            String submittedCompanyName,
            String submittedPostingTitle,
            String companyName,
            String postingTitle
    ) {
    }

    private record StageStamp(
            long revision,
            OffsetDateTime updatedAt,
            String result,
            OffsetDateTime hiddenAt,
            String title
    ) {
    }

    private record ConcurrentResult<T>(List<T> values, List<Throwable> errors) {
    }
}
