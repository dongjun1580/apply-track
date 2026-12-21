package com.applytrack.progress.application;

import com.applytrack.progress.domain.StageKind;
import com.applytrack.progress.domain.StageResult;
import com.applytrack.progress.domain.StageTitle;

public record UpdateStageInput(Long revision, String kind, String title, String result) {
    public UpdateStageInput {
        if (revision == null || revision < 0) {
            throw new ProgressFailure.InvalidStage();
        }
        try {
            kind = StageKind.parse(kind).name();
            title = StageTitle.normalize(title);
            result = StageResult.parse(result).name();
        } catch (IllegalArgumentException error) {
            throw new ProgressFailure.InvalidStage();
        }
    }
}
