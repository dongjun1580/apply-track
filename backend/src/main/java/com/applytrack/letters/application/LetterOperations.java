package com.applytrack.letters.application;

import java.util.UUID;

public interface LetterOperations {
    LetterPage<LetterSummary> list(UUID owner, UUID applicationId, int page, int size);

    LetterView get(UUID owner, UUID applicationId, UUID letterId);

    LetterView create(UUID owner, UUID applicationId, CreateLetterInput input);

    LetterView saveAnswers(UUID owner, UUID applicationId, UUID letterId, SaveAnswersInput input);

    LetterView confirm(UUID owner, UUID applicationId, UUID letterId, ConfirmLetterInput input);

    LetterView fork(UUID owner, UUID applicationId, UUID letterId, ForkLetterInput input);
}
