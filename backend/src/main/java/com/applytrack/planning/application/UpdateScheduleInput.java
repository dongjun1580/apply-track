package com.applytrack.planning.application;

import com.applytrack.planning.domain.PlanningLimits;
import com.applytrack.planning.domain.PlanningTexts;
import com.applytrack.planning.domain.PlanningTitle;
import com.applytrack.planning.domain.PlanningUrl;
import com.applytrack.planning.domain.ScheduleStatus;
import com.applytrack.planning.domain.ScheduleTime;
import java.time.OffsetDateTime;
import java.util.UUID;

public record UpdateScheduleInput(
        Long revision,
        UUID stageId,
        String title,
        String startsAt,
        String timeZone,
        String location,
        String joinUrl,
        String materials,
        String notes,
        String status
) {
    public UpdateScheduleInput {
        if (revision == null || revision < 0) {
            throw new PlanningFailure.InvalidSchedule();
        }
        try {
            title = PlanningTitle.normalize(title);
            startsAt = ScheduleTime.parse(startsAt).toString();
            timeZone = ScheduleTime.timeZone(timeZone);
            location = PlanningTexts.optional(location, PlanningLimits.MAX_DETAIL_LENGTH);
            joinUrl = PlanningUrl.normalize(joinUrl);
            materials = PlanningTexts.optional(materials, PlanningLimits.MAX_DETAIL_LENGTH);
            notes = PlanningTexts.optional(notes, PlanningLimits.MAX_NOTES_LENGTH);
            status = ScheduleStatus.parse(status).name();
        } catch (IllegalArgumentException error) {
            throw new PlanningFailure.InvalidSchedule();
        }
    }

    public OffsetDateTime startsAtTime() {
        return OffsetDateTime.parse(startsAt);
    }
}
