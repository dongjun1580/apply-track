package com.applytrack.preparation.application;

import java.util.UUID;

public interface PreparationStore {
    StoredPreparation visible(UUID owner, UUID applicationId);

    CaptureCreatedSnapshot addCapture(UUID owner, UUID applicationId, CaptureInput input);

    StoredPreparation hideCapture(UUID owner, UUID applicationId, UUID captureId, long revision);

    StoredPreparation replaceQuestions(UUID owner, UUID applicationId, ReplaceQuestionsInput input);

    record CaptureCreatedSnapshot(UUID captureId, StoredPreparation preparation) {
    }
}
