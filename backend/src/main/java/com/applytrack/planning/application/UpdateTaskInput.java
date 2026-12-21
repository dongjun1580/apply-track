package com.applytrack.planning.application;

import com.applytrack.planning.domain.PlanningLimits;
import com.applytrack.planning.domain.PlanningTexts;
import com.applytrack.planning.domain.PlanningTitle;
import com.applytrack.planning.domain.PlanningUrl;
import com.applytrack.planning.domain.TaskStatus;

public record UpdateTaskInput(Long revision, String title, String linkUrl, String notes, String status) {
    public UpdateTaskInput {
        if (revision == null || revision < 0) {
            throw new PlanningFailure.InvalidTask();
        }
        try {
            title = PlanningTitle.normalize(title);
            linkUrl = PlanningUrl.normalize(linkUrl);
            notes = PlanningTexts.optional(notes, PlanningLimits.MAX_NOTES_LENGTH);
            status = TaskStatus.parse(status).name();
        } catch (IllegalArgumentException error) {
            throw new PlanningFailure.InvalidTask();
        }
    }
}
