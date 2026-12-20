package com.applytrack.preparation.application;

import java.util.List;
import java.util.UUID;

public record StoredPreparation(
        UUID applicationId,
        UUID ownerId,
        String submissionStatus,
        long revision,
        List<StoredCapture> captures,
        List<StoredQuestion> questions
) {
}
