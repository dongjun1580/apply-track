package com.applytrack.planning.adapter.persistence;

import com.applytrack.planning.application.CreateScheduleInput;
import com.applytrack.planning.application.CreateTaskInput;
import com.applytrack.planning.application.PlanningFailure;
import com.applytrack.planning.application.PlanningStore;
import com.applytrack.planning.application.SchedulePage;
import com.applytrack.planning.application.ScheduleView;
import com.applytrack.planning.application.StoredApplication;
import com.applytrack.planning.application.StoredSchedule;
import com.applytrack.planning.application.StoredTask;
import com.applytrack.planning.application.TaskPage;
import com.applytrack.planning.application.TaskView;
import com.applytrack.planning.application.UpcomingScheduleView;
import com.applytrack.planning.application.UpcomingSchedules;
import com.applytrack.planning.application.UpdateScheduleInput;
import com.applytrack.planning.application.UpdateTaskInput;
import com.applytrack.planning.domain.CompletionTimes;
import com.applytrack.planning.domain.ScheduleTime;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

@Component
public class JdbcPlanningStore implements PlanningStore {
    private static final String SCHEDULE_SELECT = """
            select s.id, s.application_id, s.owner_id, s.request_id, s.creation_fingerprint,
                   s.stage_id, st.title as stage_title, st.hidden_at as stage_hidden_at,
                   s.title, s.starts_at, s.time_zone, s.location, s.join_url, s.materials, s.notes,
                   s.status, s.completed_at, s.revision, s.hidden_at, s.created_at, s.updated_at
            from application_schedule s
            left join application_stage st
              on st.id = s.stage_id and st.application_id = s.application_id and st.owner_id = s.owner_id
            """;

    private final JdbcTemplate jdbc;
    private final TransactionTemplate write;

    public JdbcPlanningStore(JdbcTemplate jdbc, PlatformTransactionManager manager) {
        this.jdbc = jdbc;
        this.write = new TransactionTemplate(manager);
        this.write.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.write.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public SchedulePage listSchedules(UUID owner, UUID applicationId, int page, int size) {
        requireVisibleApplication(owner, applicationId);
        Long total = jdbc.queryForObject("""
                select count(*) from application_schedule
                where application_id = ? and owner_id = ? and hidden_at is null
                """, Long.class, applicationId, owner);
        long totalElements = total == null ? 0 : total;
        List<ScheduleView> items = jdbc.query(SCHEDULE_SELECT + """
                where s.application_id = ? and s.owner_id = ? and s.hidden_at is null
                order by s.starts_at asc, s.id asc
                limit ? offset ?
                """, this::mapScheduleView, applicationId, owner, size, (long) page * size);
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / size);
        return new SchedulePage(items, page, size, totalElements, totalPages);
    }

    public StoredSchedule createSchedule(
            UUID owner,
            UUID applicationId,
            CreateScheduleInput input,
            OffsetDateTime now
    ) {
        try {
            return write.execute(tx -> createScheduleLocked(owner, applicationId, input, now));
        } catch (DataIntegrityViolationException error) {
            requireVisibleApplication(owner, applicationId);
            var replay = findScheduleByRequest(owner, applicationId, input.requestId());
            if (replay.isPresent()) {
                return replaySchedule(replay.get(), input);
            }
            throw error;
        }
    }

    public StoredSchedule updateSchedule(
            UUID owner,
            UUID applicationId,
            UUID scheduleId,
            UpdateScheduleInput input,
            OffsetDateTime now
    ) {
        return write.execute(tx -> updateScheduleLocked(owner, applicationId, scheduleId, input, now));
    }

    public void hideSchedule(UUID owner, UUID applicationId, UUID scheduleId, long revision, OffsetDateTime now) {
        write.executeWithoutResult(tx -> hideScheduleLocked(owner, applicationId, scheduleId, revision, now));
    }

    public UpcomingSchedules upcoming(UUID owner, int size, OffsetDateTime asOf) {
        List<UpcomingScheduleView> items = jdbc.query("""
                select s.id, s.application_id, s.owner_id, s.request_id, s.creation_fingerprint,
                       s.stage_id, st.title as stage_title, st.hidden_at as stage_hidden_at,
                       s.title, s.starts_at, s.time_zone, s.location, s.join_url, s.materials, s.notes,
                       s.status, s.completed_at, s.revision, s.hidden_at, s.created_at, s.updated_at,
                       a.company_name, a.posting_title
                from application_schedule s
                join job_application a on a.id = s.application_id and a.owner_id = s.owner_id
                left join application_stage st
                  on st.id = s.stage_id and st.application_id = s.application_id and st.owner_id = s.owner_id
                where s.owner_id = ?
                  and s.hidden_at is null
                  and s.status = 'PLANNED'
                  and s.starts_at >= ?
                  and a.trashed_at is null
                order by s.starts_at asc, s.id asc
                limit ?
                """, this::mapUpcoming, owner, asOf, size);
        return new UpcomingSchedules(items, asOf);
    }

    public TaskPage listTasks(UUID owner, UUID applicationId, int page, int size) {
        requireVisibleApplication(owner, applicationId);
        Long total = jdbc.queryForObject("""
                select count(*) from review_task
                where application_id = ? and owner_id = ? and hidden_at is null
                """, Long.class, applicationId, owner);
        long totalElements = total == null ? 0 : total;
        List<TaskView> items = jdbc.query("""
                select id, application_id, title, link_url, notes, status, completed_at,
                       revision, hidden_at, created_at, updated_at
                from review_task
                where application_id = ? and owner_id = ? and hidden_at is null
                order by created_at asc, id asc
                limit ? offset ?
                """, this::mapTaskView, applicationId, owner, size, (long) page * size);
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / size);
        return new TaskPage(items, page, size, totalElements, totalPages);
    }

    public StoredTask createTask(UUID owner, UUID applicationId, CreateTaskInput input, OffsetDateTime now) {
        try {
            return write.execute(tx -> createTaskLocked(owner, applicationId, input, now));
        } catch (DataIntegrityViolationException error) {
            requireVisibleApplication(owner, applicationId);
            var replay = findTaskByRequest(owner, applicationId, input.requestId());
            if (replay.isPresent()) {
                return replayTask(replay.get(), input);
            }
            throw error;
        }
    }

    public StoredTask updateTask(
            UUID owner,
            UUID applicationId,
            UUID taskId,
            UpdateTaskInput input,
            OffsetDateTime now
    ) {
        return write.execute(tx -> updateTaskLocked(owner, applicationId, taskId, input, now));
    }

    public void hideTask(UUID owner, UUID applicationId, UUID taskId, long revision, OffsetDateTime now) {
        write.executeWithoutResult(tx -> hideTaskLocked(owner, applicationId, taskId, revision, now));
    }

    private StoredSchedule createScheduleLocked(
            UUID owner,
            UUID applicationId,
            CreateScheduleInput input,
            OffsetDateTime now
    ) {
        StoredApplication application = lockVisibleApplication(owner, applicationId);
        var existing = findScheduleByRequest(application.ownerId(), applicationId, input.requestId());
        if (existing.isPresent()) {
            return replaySchedule(existing.get(), input);
        }
        requireSubmitted(application);
        requireActiveStageIfPresent(application.ownerId(), applicationId, input.stageId());
        UUID scheduleId = UUID.randomUUID();
        OffsetDateTime completedAt = CompletionTimes.next(null, null, input.status(), now);
        jdbc.update("""
                insert into application_schedule(
                    id, application_id, owner_id, request_id, creation_fingerprint, stage_id,
                    title, starts_at, time_zone, location, join_url, materials, notes,
                    status, completed_at, revision, created_at, updated_at, hidden_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, null)
                """,
                scheduleId,
                applicationId,
                application.ownerId(),
                input.requestId(),
                input.fingerprint(),
                input.stageId(),
                input.title(),
                input.startsAtTime(),
                input.timeZone(),
                input.location(),
                input.joinUrl(),
                input.materials(),
                input.notes(),
                input.status(),
                completedAt,
                now,
                now
        );
        return loadSchedule(application.ownerId(), applicationId, scheduleId);
    }

    private StoredSchedule updateScheduleLocked(
            UUID owner,
            UUID applicationId,
            UUID scheduleId,
            UpdateScheduleInput input,
            OffsetDateTime now
    ) {
        StoredApplication application = lockVisibleApplication(owner, applicationId);
        StoredSchedule schedule = lockOwnedSchedule(application.ownerId(), applicationId, scheduleId);
        if (schedule.hiddenAt() != null) {
            throw new PlanningFailure.MissingSchedule();
        }
        if (sameScheduleContent(schedule, input)) {
            return schedule;
        }
        requireSubmitted(application);
        if (schedule.revision() != input.revision()) {
            throw new PlanningFailure.RevisionConflict();
        }
        requireRevisionRoom(schedule.revision());
        if (!Objects.equals(schedule.stageId(), input.stageId())) {
            requireActiveStageIfPresent(application.ownerId(), applicationId, input.stageId());
        }
        OffsetDateTime completedAt = CompletionTimes.next(
                schedule.status(), schedule.completedAt(), input.status(), now);
        int updated = jdbc.update("""
                update application_schedule
                set stage_id = ?, title = ?, starts_at = ?, time_zone = ?, location = ?, join_url = ?,
                    materials = ?, notes = ?, status = ?, completed_at = ?,
                    revision = revision + 1, updated_at = ?
                where id = ? and application_id = ? and owner_id = ? and revision = ? and hidden_at is null
                  and revision < ?
                """,
                input.stageId(),
                input.title(),
                input.startsAtTime(),
                input.timeZone(),
                input.location(),
                input.joinUrl(),
                input.materials(),
                input.notes(),
                input.status(),
                completedAt,
                now,
                scheduleId,
                applicationId,
                application.ownerId(),
                input.revision(),
                Long.MAX_VALUE
        );
        if (updated != 1) {
            throw new PlanningFailure.RevisionConflict();
        }
        return loadSchedule(application.ownerId(), applicationId, scheduleId);
    }

    private void hideScheduleLocked(
            UUID owner,
            UUID applicationId,
            UUID scheduleId,
            long revision,
            OffsetDateTime now
    ) {
        StoredApplication application = lockVisibleApplication(owner, applicationId);
        StoredSchedule schedule = lockOwnedSchedule(application.ownerId(), applicationId, scheduleId);
        if (schedule.hiddenAt() != null) {
            return;
        }
        requireSubmitted(application);
        if (schedule.revision() != revision) {
            throw new PlanningFailure.RevisionConflict();
        }
        requireRevisionRoom(schedule.revision());
        int updated = jdbc.update("""
                update application_schedule
                set hidden_at = ?, updated_at = ?, revision = revision + 1
                where id = ? and application_id = ? and owner_id = ? and revision = ? and hidden_at is null
                  and revision < ?
                """, now, now, scheduleId, applicationId, application.ownerId(), revision, Long.MAX_VALUE);
        if (updated != 1) {
            throw new PlanningFailure.RevisionConflict();
        }
    }

    private StoredTask createTaskLocked(
            UUID owner,
            UUID applicationId,
            CreateTaskInput input,
            OffsetDateTime now
    ) {
        StoredApplication application = lockVisibleApplication(owner, applicationId);
        var existing = findTaskByRequest(application.ownerId(), applicationId, input.requestId());
        if (existing.isPresent()) {
            return replayTask(existing.get(), input);
        }
        UUID taskId = UUID.randomUUID();
        OffsetDateTime completedAt = CompletionTimes.next(null, null, input.status(), now);
        jdbc.update("""
                insert into review_task(
                    id, application_id, owner_id, request_id, creation_fingerprint,
                    title, link_url, notes, status, completed_at, revision, created_at, updated_at, hidden_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, null)
                """,
                taskId,
                applicationId,
                application.ownerId(),
                input.requestId(),
                input.fingerprint(),
                input.title(),
                input.linkUrl(),
                input.notes(),
                input.status(),
                completedAt,
                now,
                now
        );
        return loadTask(application.ownerId(), applicationId, taskId);
    }

    private StoredTask updateTaskLocked(
            UUID owner,
            UUID applicationId,
            UUID taskId,
            UpdateTaskInput input,
            OffsetDateTime now
    ) {
        StoredApplication application = lockVisibleApplication(owner, applicationId);
        StoredTask task = lockOwnedTask(application.ownerId(), applicationId, taskId);
        if (task.hiddenAt() != null) {
            throw new PlanningFailure.MissingTask();
        }
        if (sameTaskContent(task, input)) {
            return task;
        }
        if (task.revision() != input.revision()) {
            throw new PlanningFailure.RevisionConflict();
        }
        requireRevisionRoom(task.revision());
        OffsetDateTime completedAt = CompletionTimes.next(task.status(), task.completedAt(), input.status(), now);
        int updated = jdbc.update("""
                update review_task
                set title = ?, link_url = ?, notes = ?, status = ?, completed_at = ?,
                    revision = revision + 1, updated_at = ?
                where id = ? and application_id = ? and owner_id = ? and revision = ? and hidden_at is null
                  and revision < ?
                """,
                input.title(),
                input.linkUrl(),
                input.notes(),
                input.status(),
                completedAt,
                now,
                taskId,
                applicationId,
                application.ownerId(),
                input.revision(),
                Long.MAX_VALUE
        );
        if (updated != 1) {
            throw new PlanningFailure.RevisionConflict();
        }
        return loadTask(application.ownerId(), applicationId, taskId);
    }

    private void hideTaskLocked(
            UUID owner,
            UUID applicationId,
            UUID taskId,
            long revision,
            OffsetDateTime now
    ) {
        StoredApplication application = lockVisibleApplication(owner, applicationId);
        StoredTask task = lockOwnedTask(application.ownerId(), applicationId, taskId);
        if (task.hiddenAt() != null) {
            return;
        }
        if (task.revision() != revision) {
            throw new PlanningFailure.RevisionConflict();
        }
        requireRevisionRoom(task.revision());
        int updated = jdbc.update("""
                update review_task
                set hidden_at = ?, updated_at = ?, revision = revision + 1
                where id = ? and application_id = ? and owner_id = ? and revision = ? and hidden_at is null
                  and revision < ?
                """, now, now, taskId, applicationId, application.ownerId(), revision, Long.MAX_VALUE);
        if (updated != 1) {
            throw new PlanningFailure.RevisionConflict();
        }
    }

    private StoredSchedule replaySchedule(StoredSchedule existing, CreateScheduleInput input) {
        if (!input.fingerprint().equals(existing.creationFingerprint())) {
            throw new PlanningFailure.RequestConflict();
        }
        return existing;
    }

    private StoredTask replayTask(StoredTask existing, CreateTaskInput input) {
        if (!input.fingerprint().equals(existing.creationFingerprint())) {
            throw new PlanningFailure.RequestConflict();
        }
        return existing;
    }

    private static boolean sameScheduleContent(StoredSchedule schedule, UpdateScheduleInput input) {
        return Objects.equals(schedule.stageId(), input.stageId())
                && schedule.title().equals(input.title())
                && ScheduleTime.normalize(schedule.startsAt()).toInstant().equals(input.startsAtTime().toInstant())
                && schedule.timeZone().equals(input.timeZone())
                && schedule.location().equals(input.location())
                && schedule.joinUrl().equals(input.joinUrl())
                && schedule.materials().equals(input.materials())
                && schedule.notes().equals(input.notes())
                && schedule.status().equals(input.status());
    }

    private static boolean sameTaskContent(StoredTask task, UpdateTaskInput input) {
        return task.title().equals(input.title())
                && task.linkUrl().equals(input.linkUrl())
                && task.notes().equals(input.notes())
                && task.status().equals(input.status());
    }

    private void requireActiveStageIfPresent(UUID owner, UUID applicationId, UUID stageId) {
        if (stageId == null) {
            return;
        }
        var rows = jdbc.query("""
                select id, hidden_at from application_stage
                where id = ? and application_id = ? and owner_id = ?
                for update
                """, (row, index) -> row.getObject("hidden_at", OffsetDateTime.class),
                stageId, applicationId, owner);
        if (rows.isEmpty() || rows.getFirst() != null) {
            throw new PlanningFailure.MissingStage();
        }
    }

    private static void requireRevisionRoom(long revision) {
        if (revision == Long.MAX_VALUE) {
            throw new PlanningFailure.RevisionConflict();
        }
    }

    private void requireVisibleApplication(UUID owner, UUID applicationId) {
        if (findVisibleApplication(owner, applicationId).isEmpty()) {
            throw new PlanningFailure.MissingApplication();
        }
    }

    private Optional<StoredApplication> findVisibleApplication(UUID owner, UUID applicationId) {
        var rows = jdbc.query("""
                select id, owner_id, submission_status
                from job_application
                where id = ? and owner_id = ? and trashed_at is null
                """, this::mapApplication, applicationId, owner);
        return rows.stream().findFirst();
    }

    private StoredApplication lockVisibleApplication(UUID owner, UUID applicationId) {
        var rows = jdbc.query("""
                select id, owner_id, submission_status
                from job_application
                where id = ? and owner_id = ? and trashed_at is null
                for update
                """, this::mapApplication, applicationId, owner);
        if (rows.isEmpty()) {
            throw new PlanningFailure.MissingApplication();
        }
        return rows.getFirst();
    }

    private Optional<StoredSchedule> findScheduleByRequest(UUID owner, UUID applicationId, UUID requestId) {
        var rows = jdbc.query(SCHEDULE_SELECT + """
                where s.application_id = ? and s.owner_id = ? and s.request_id = ?
                """, this::mapSchedule, applicationId, owner, requestId);
        return rows.stream().findFirst();
    }

    private StoredSchedule lockOwnedSchedule(UUID owner, UUID applicationId, UUID scheduleId) {
        var rows = jdbc.query("""
                select s.id, s.application_id, s.owner_id, s.request_id, s.creation_fingerprint,
                       s.stage_id, st.title as stage_title, st.hidden_at as stage_hidden_at,
                       s.title, s.starts_at, s.time_zone, s.location, s.join_url, s.materials, s.notes,
                       s.status, s.completed_at, s.revision, s.hidden_at, s.created_at, s.updated_at
                from application_schedule s
                left join application_stage st
                  on st.id = s.stage_id and st.application_id = s.application_id and st.owner_id = s.owner_id
                where s.id = ? and s.application_id = ? and s.owner_id = ?
                for update of s
                """, this::mapSchedule, scheduleId, applicationId, owner);
        if (rows.isEmpty()) {
            throw new PlanningFailure.MissingSchedule();
        }
        return rows.getFirst();
    }

    private StoredSchedule loadSchedule(UUID owner, UUID applicationId, UUID scheduleId) {
        var rows = jdbc.query(SCHEDULE_SELECT + """
                where s.id = ? and s.application_id = ? and s.owner_id = ?
                """, this::mapSchedule, scheduleId, applicationId, owner);
        if (rows.isEmpty()) {
            throw new PlanningFailure.MissingSchedule();
        }
        return rows.getFirst();
    }

    private Optional<StoredTask> findTaskByRequest(UUID owner, UUID applicationId, UUID requestId) {
        var rows = jdbc.query("""
                select id, application_id, owner_id, request_id, creation_fingerprint,
                       title, link_url, notes, status, completed_at, revision, hidden_at, created_at, updated_at
                from review_task
                where application_id = ? and owner_id = ? and request_id = ?
                """, this::mapTask, applicationId, owner, requestId);
        return rows.stream().findFirst();
    }

    private StoredTask lockOwnedTask(UUID owner, UUID applicationId, UUID taskId) {
        var rows = jdbc.query("""
                select id, application_id, owner_id, request_id, creation_fingerprint,
                       title, link_url, notes, status, completed_at, revision, hidden_at, created_at, updated_at
                from review_task
                where id = ? and application_id = ? and owner_id = ?
                for update
                """, this::mapTask, taskId, applicationId, owner);
        if (rows.isEmpty()) {
            throw new PlanningFailure.MissingTask();
        }
        return rows.getFirst();
    }

    private StoredTask loadTask(UUID owner, UUID applicationId, UUID taskId) {
        var rows = jdbc.query("""
                select id, application_id, owner_id, request_id, creation_fingerprint,
                       title, link_url, notes, status, completed_at, revision, hidden_at, created_at, updated_at
                from review_task
                where id = ? and application_id = ? and owner_id = ?
                """, this::mapTask, taskId, applicationId, owner);
        if (rows.isEmpty()) {
            throw new PlanningFailure.MissingTask();
        }
        return rows.getFirst();
    }

    private static void requireSubmitted(StoredApplication application) {
        if (!"SUBMITTED".equals(application.submissionStatus())) {
            throw new PlanningFailure.NotSubmitted();
        }
    }

    private StoredApplication mapApplication(ResultSet row, int index) throws SQLException {
        return new StoredApplication(
                row.getObject("id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getString("submission_status")
        );
    }

    private StoredSchedule mapSchedule(ResultSet row, int index) throws SQLException {
        UUID stageId = row.getObject("stage_id", UUID.class);
        OffsetDateTime stageHiddenAt = row.getObject("stage_hidden_at", OffsetDateTime.class);
        return new StoredSchedule(
                row.getObject("id", UUID.class),
                row.getObject("application_id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getObject("request_id", UUID.class),
                row.getString("creation_fingerprint"),
                stageId,
                stageId == null ? null : row.getString("stage_title"),
                stageId != null && stageHiddenAt != null,
                row.getString("title"),
                utc(row.getObject("starts_at", OffsetDateTime.class)),
                row.getString("time_zone"),
                row.getString("location"),
                row.getString("join_url"),
                row.getString("materials"),
                row.getString("notes"),
                row.getString("status"),
                utc(row.getObject("completed_at", OffsetDateTime.class)),
                row.getLong("revision"),
                utc(row.getObject("hidden_at", OffsetDateTime.class)),
                utc(row.getObject("created_at", OffsetDateTime.class)),
                utc(row.getObject("updated_at", OffsetDateTime.class))
        );
    }

    private ScheduleView mapScheduleView(ResultSet row, int index) throws SQLException {
        StoredSchedule stored = mapSchedule(row, index);
        return new ScheduleView(
                stored.id(),
                stored.applicationId(),
                stored.stageId(),
                stored.stageTitle(),
                stored.stageHidden(),
                stored.title(),
                stored.startsAt(),
                stored.timeZone(),
                stored.location(),
                stored.joinUrl(),
                stored.materials(),
                stored.notes(),
                stored.status(),
                stored.completedAt(),
                stored.revision(),
                stored.hiddenAt(),
                stored.createdAt(),
                stored.updatedAt()
        );
    }

    private UpcomingScheduleView mapUpcoming(ResultSet row, int index) throws SQLException {
        StoredSchedule stored = mapSchedule(row, index);
        return new UpcomingScheduleView(
                stored.id(),
                stored.applicationId(),
                stored.stageId(),
                stored.stageTitle(),
                stored.stageHidden(),
                stored.title(),
                stored.startsAt(),
                stored.timeZone(),
                stored.location(),
                stored.joinUrl(),
                stored.materials(),
                stored.notes(),
                stored.status(),
                stored.completedAt(),
                stored.revision(),
                stored.hiddenAt(),
                stored.createdAt(),
                stored.updatedAt(),
                row.getString("company_name"),
                row.getString("posting_title")
        );
    }

    private StoredTask mapTask(ResultSet row, int index) throws SQLException {
        return new StoredTask(
                row.getObject("id", UUID.class),
                row.getObject("application_id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getObject("request_id", UUID.class),
                row.getString("creation_fingerprint"),
                row.getString("title"),
                row.getString("link_url"),
                row.getString("notes"),
                row.getString("status"),
                utc(row.getObject("completed_at", OffsetDateTime.class)),
                row.getLong("revision"),
                utc(row.getObject("hidden_at", OffsetDateTime.class)),
                utc(row.getObject("created_at", OffsetDateTime.class)),
                utc(row.getObject("updated_at", OffsetDateTime.class))
        );
    }

    private TaskView mapTaskView(ResultSet row, int index) throws SQLException {
        return new TaskView(
                row.getObject("id", UUID.class),
                row.getObject("application_id", UUID.class),
                row.getString("title"),
                row.getString("link_url"),
                row.getString("notes"),
                row.getString("status"),
                utc(row.getObject("completed_at", OffsetDateTime.class)),
                row.getLong("revision"),
                utc(row.getObject("hidden_at", OffsetDateTime.class)),
                utc(row.getObject("created_at", OffsetDateTime.class)),
                utc(row.getObject("updated_at", OffsetDateTime.class))
        );
    }

    private static OffsetDateTime utc(OffsetDateTime value) {
        return value == null ? null : value.withOffsetSameInstant(java.time.ZoneOffset.UTC);
    }
}
