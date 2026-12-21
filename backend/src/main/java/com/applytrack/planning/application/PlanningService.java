package com.applytrack.planning.application;

import com.applytrack.planning.domain.PlanningLimits;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Objects;
import java.util.UUID;

public final class PlanningService implements PlanningOperations {
    private final PlanningStore store;
    private final Clock clock;

    public PlanningService(PlanningStore store, Clock clock) {
        this.store = Objects.requireNonNull(store, "Planning store is required");
        this.clock = Objects.requireNonNull(clock, "Clock is required");
    }

    public SchedulePage listSchedules(UUID owner, UUID applicationId, int page, int size) {
        if (applicationId == null || page < 0 || size < 1 || size > PlanningLimits.MAX_PAGE_SIZE) {
            throw new PlanningFailure.InvalidSchedule();
        }
        return store.listSchedules(owner, applicationId, page, size);
    }

    public ScheduleView createSchedule(UUID owner, UUID applicationId, CreateScheduleInput input) {
        if (applicationId == null || input == null) {
            throw new PlanningFailure.InvalidSchedule();
        }
        return scheduleView(store.createSchedule(owner, applicationId, input, nowMicros()));
    }

    public ScheduleView updateSchedule(UUID owner, UUID applicationId, UUID scheduleId, UpdateScheduleInput input) {
        if (applicationId == null || scheduleId == null || input == null) {
            throw new PlanningFailure.InvalidSchedule();
        }
        return scheduleView(store.updateSchedule(owner, applicationId, scheduleId, input, nowMicros()));
    }

    public void hideSchedule(UUID owner, UUID applicationId, UUID scheduleId, long revision) {
        if (applicationId == null || scheduleId == null || revision < 0) {
            throw new PlanningFailure.InvalidSchedule();
        }
        store.hideSchedule(owner, applicationId, scheduleId, revision, nowMicros());
    }

    public UpcomingSchedules upcoming(UUID owner, int size) {
        if (size < 1 || size > PlanningLimits.MAX_UPCOMING_SIZE) {
            throw new PlanningFailure.InvalidSchedule();
        }
        return store.upcoming(owner, size, nowMicros());
    }

    public TaskPage listTasks(UUID owner, UUID applicationId, int page, int size) {
        if (applicationId == null || page < 0 || size < 1 || size > PlanningLimits.MAX_PAGE_SIZE) {
            throw new PlanningFailure.InvalidTask();
        }
        return store.listTasks(owner, applicationId, page, size);
    }

    public TaskView createTask(UUID owner, UUID applicationId, CreateTaskInput input) {
        if (applicationId == null || input == null) {
            throw new PlanningFailure.InvalidTask();
        }
        return taskView(store.createTask(owner, applicationId, input, nowMicros()));
    }

    public TaskView updateTask(UUID owner, UUID applicationId, UUID taskId, UpdateTaskInput input) {
        if (applicationId == null || taskId == null || input == null) {
            throw new PlanningFailure.InvalidTask();
        }
        return taskView(store.updateTask(owner, applicationId, taskId, input, nowMicros()));
    }

    public void hideTask(UUID owner, UUID applicationId, UUID taskId, long revision) {
        if (applicationId == null || taskId == null || revision < 0) {
            throw new PlanningFailure.InvalidTask();
        }
        store.hideTask(owner, applicationId, taskId, revision, nowMicros());
    }

    static ScheduleView scheduleView(StoredSchedule stored) {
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

    static TaskView taskView(StoredTask stored) {
        return new TaskView(
                stored.id(),
                stored.applicationId(),
                stored.title(),
                stored.linkUrl(),
                stored.notes(),
                stored.status(),
                stored.completedAt(),
                stored.revision(),
                stored.hiddenAt(),
                stored.createdAt(),
                stored.updatedAt()
        );
    }

    private OffsetDateTime nowMicros() {
        return OffsetDateTime.ofInstant(clock.instant().truncatedTo(ChronoUnit.MICROS), ZoneOffset.UTC);
    }
}
