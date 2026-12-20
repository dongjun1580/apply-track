package com.applytrack.preparation.application;

import java.util.UUID;

public interface PreparationOperations {
    PreparationView get(UUID owner, UUID applicationId);

    CaptureCreated addCapture(UUID owner, UUID applicationId, CaptureInput input);

    PreparationView hideCapture(UUID owner, UUID applicationId, UUID captureId, Long revision);

    PreparationView replaceQuestions(UUID owner, UUID applicationId, ReplaceQuestionsInput input);
}
