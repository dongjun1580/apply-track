package com.applytrack.progress.application;

import com.applytrack.progress.domain.OverallStatus;

public record UpdateProgressInput(Long revision, String overallStatus) {
    public UpdateProgressInput {
        if (revision == null || revision < 0) {
            throw new ProgressFailure.InvalidProgress();
        }
        try {
            overallStatus = OverallStatus.parse(overallStatus).name();
        } catch (IllegalArgumentException error) {
            throw new ProgressFailure.InvalidProgress();
        }
    }
}
