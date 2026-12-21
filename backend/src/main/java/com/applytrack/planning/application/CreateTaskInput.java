package com.applytrack.planning.application;

import com.applytrack.planning.domain.PlanningFingerprints;
import com.applytrack.planning.domain.PlanningLimits;
import com.applytrack.planning.domain.PlanningTexts;
import com.applytrack.planning.domain.PlanningTitle;
import com.applytrack.planning.domain.PlanningUrl;
import com.applytrack.planning.domain.TaskStatus;
import java.util.UUID;

public record CreateTaskInput(UUID requestId, String title, String linkUrl, String notes, String status) {
    public CreateTaskInput {
        if (requestId == null) {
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

    public String fingerprint() {
        return PlanningFingerprints.task(title, linkUrl, notes, status);
    }
}
