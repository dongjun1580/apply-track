package com.applytrack.progress.application;

import java.util.UUID;

public interface ProgressOperations {
    ProgressView getProgress(UUID owner, UUID applicationId);

    ProgressView updateOverall(UUID owner, UUID applicationId, UpdateProgressInput input);

    StagePage listStages(UUID owner, UUID applicationId, int page, int size);

    StageView createStage(UUID owner, UUID applicationId, CreateStageInput input);

    StageView updateStage(UUID owner, UUID applicationId, UUID stageId, UpdateStageInput input);

    void hideStage(UUID owner, UUID applicationId, UUID stageId, long revision);
}
