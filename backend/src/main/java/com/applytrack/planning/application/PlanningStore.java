package com.applytrack.planning.application;

import java.time.OffsetDateTime;
import java.util.UUID;

public interface PlanningStore {
    SchedulePage listSchedules(UUID owner, UUID applicationId, int page, int size);

    StoredSchedule createSchedule(UUID owner, UUID applicationId, CreateScheduleInput input, OffsetDateTime now);

    StoredSchedule updateSchedule(
            UUID owner,
            UUID applicationId,
            UUID scheduleId,
            UpdateScheduleInput input,
            OffsetDateTime now
    );

    void hideSchedule(UUID owner, UUID applicationId, UUID scheduleId, long revision, OffsetDateTime now);

    UpcomingSchedules upcoming(UUID owner, int size, OffsetDateTime asOf);

    TaskPage listTasks(UUID owner, UUID applicationId, int page, int size);

    StoredTask createTask(UUID owner, UUID applicationId, CreateTaskInput input, OffsetDateTime now);

    StoredTask updateTask(UUID owner, UUID applicationId, UUID taskId, UpdateTaskInput input, OffsetDateTime now);

    void hideTask(UUID owner, UUID applicationId, UUID taskId, long revision, OffsetDateTime now);
}
