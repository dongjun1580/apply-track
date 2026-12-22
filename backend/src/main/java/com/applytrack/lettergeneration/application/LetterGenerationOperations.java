package com.applytrack.lettergeneration.application;

import com.applytrack.letters.application.LetterView;
import java.util.UUID;

public interface LetterGenerationOperations {
    CreateLetterGenerationResult request(UUID owner, UUID applicationId, CreateLetterGenerationInput input);

    LetterGenerationPage<LetterGenerationSummary> list(UUID owner, UUID applicationId, int page, int size);

    LetterGenerationView get(UUID owner, UUID applicationId, UUID jobId);

    LetterGenerationCapabilityView capability(UUID owner, UUID applicationId);

    ImportLetterGenerationResult importCandidate(UUID owner, UUID applicationId, UUID jobId, ImportLetterGenerationInput input);
}
