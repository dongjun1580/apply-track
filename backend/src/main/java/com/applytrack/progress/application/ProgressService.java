package com.applytrack.progress.application;

import com.applytrack.progress.domain.ProgressLimits;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Objects;
import java.util.UUID;

public final class ProgressService implements ProgressOperations {
    private final ProgressStore store;
    private final Clock clock;

    public ProgressService(ProgressStore store, Clock clock) {
        this.store = Objects.requireNonNull(store, "Progress store is required");
        this.clock = Objects.requireNonNull(clock, "Clock is required");
    }

    public ProgressView getProgress(UUID owner, UUID applicationId) {
        if (applicationId == null) {
            throw new ProgressFailure.InvalidProgress();
        }
        return progressView(store.getProgress(owner, applicationId));
    }

    public ProgressView updateOverall(UUID owner, UUID applicationId, UpdateProgressInput input) {
        if (applicationId == null || input == null) {
            throw new ProgressFailure.InvalidProgress();
        }
        return progressView(store.updateOverall(
                owner, applicationId, input.revision(), input.overallStatus(), nowMicros()));
    }

    public StagePage listStages(UUID owner, UUID applicationId, int page, int size) {
        if (applicationId == null || page < 0 || size < 1 || size > ProgressLimits.MAX_PAGE_SIZE) {
            throw new ProgressFailure.InvalidStage();
        }
        return store.listStages(owner, applicationId, page, size);
    }

    public StageView createStage(UUID owner, UUID applicationId, CreateStageInput input) {
        if (applicationId == null || input == null) {
            throw new ProgressFailure.InvalidStage();
        }
        return stageView(store.createStage(owner, applicationId, input, nowMicros()));
    }

    public StageView updateStage(UUID owner, UUID applicationId, UUID stageId, UpdateStageInput input) {
        if (applicationId == null || stageId == null || input == null) {
            throw new ProgressFailure.InvalidStage();
        }
        return stageView(store.updateStage(owner, applicationId, stageId, input, nowMicros()));
    }

    public void hideStage(UUID owner, UUID applicationId, UUID stageId, long revision) {
        if (applicationId == null || stageId == null || revision < 0) {
            throw new ProgressFailure.InvalidStage();
        }
        store.hideStage(owner, applicationId, stageId, revision, nowMicros());
    }

    private static ProgressView progressView(StoredProgress stored) {
        return new ProgressView(
                stored.applicationId(),
                stored.companyName(),
                stored.postingTitle(),
                stored.submissionStatus(),
                stored.overallStatus(),
                stored.overallRevision(),
                stored.overallUpdatedAt()
        );
    }

    private static StageView stageView(StoredStage stored) {
        return new StageView(
                stored.id(),
                stored.applicationId(),
                stored.kind(),
                stored.title(),
                stored.result(),
                stored.position(),
                stored.revision(),
                stored.hiddenAt(),
                stored.createdAt(),
                stored.updatedAt()
        );
    }

    private OffsetDateTime nowMicros() {
        return OffsetDateTime.ofInstant(clock.instant().truncatedTo(ChronoUnit.MICROS), ZoneOffset.UTC);
    }
}
