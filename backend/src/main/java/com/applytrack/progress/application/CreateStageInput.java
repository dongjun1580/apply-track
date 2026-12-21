package com.applytrack.progress.application;

import com.applytrack.progress.domain.StageFingerprints;
import com.applytrack.progress.domain.StageKind;
import com.applytrack.progress.domain.StageResult;
import com.applytrack.progress.domain.StageTitle;
import java.util.UUID;

public record CreateStageInput(UUID requestId, String kind, String title, String result) {
    public CreateStageInput {
        if (requestId == null) {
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

    public String fingerprint() {
        return StageFingerprints.creation(StageKind.valueOf(kind), title, StageResult.valueOf(result));
    }
}
