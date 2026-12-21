package com.applytrack.progress.application;

import java.time.OffsetDateTime;
import java.util.UUID;

public interface ProgressStore {
    StoredProgress getProgress(UUID owner, UUID applicationId);

    StoredProgress updateOverall(
            UUID owner,
            UUID applicationId,
            long revision,
            String overallStatus,
            OffsetDateTime now
    );

    StagePage listStages(UUID owner, UUID applicationId, int page, int size);

    StoredStage createStage(
            UUID owner,
            UUID applicationId,
            CreateStageInput input,
            OffsetDateTime now
    );

    StoredStage updateStage(
            UUID owner,
            UUID applicationId,
            UUID stageId,
            UpdateStageInput input,
            OffsetDateTime now
    );

    void hideStage(UUID owner, UUID applicationId, UUID stageId, long revision, OffsetDateTime now);
}
