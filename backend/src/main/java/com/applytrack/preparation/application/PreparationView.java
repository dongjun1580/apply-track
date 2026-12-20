package com.applytrack.preparation.application;

import java.util.List;
import java.util.UUID;

public record PreparationView(
        UUID applicationId,
        String submissionStatus,
        long revision,
        boolean automaticExtractionAvailable,
        List<CaptureView> captures,
        List<QuestionView> questions
) {
}
