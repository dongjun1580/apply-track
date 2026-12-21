package com.applytrack.planning.application;

import java.util.UUID;

public interface PlanningOperations {
    SchedulePage listSchedules(UUID owner, UUID applicationId, int page, int size);

    ScheduleView createSchedule(UUID owner, UUID applicationId, CreateScheduleInput input);

    ScheduleView updateSchedule(UUID owner, UUID applicationId, UUID scheduleId, UpdateScheduleInput input);

    void hideSchedule(UUID owner, UUID applicationId, UUID scheduleId, long revision);

    UpcomingSchedules upcoming(UUID owner, int size);

    TaskPage listTasks(UUID owner, UUID applicationId, int page, int size);

    TaskView createTask(UUID owner, UUID applicationId, CreateTaskInput input);

    TaskView updateTask(UUID owner, UUID applicationId, UUID taskId, UpdateTaskInput input);

    void hideTask(UUID owner, UUID applicationId, UUID taskId, long revision);
}
