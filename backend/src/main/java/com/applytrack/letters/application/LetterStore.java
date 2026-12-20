package com.applytrack.letters.application;

import java.time.OffsetDateTime;
import java.util.Map;
import java.util.UUID;

public interface LetterStore {
    LetterPage<LetterSummary> list(UUID owner, UUID applicationId, int page, int size);

    StoredLetter get(UUID owner, UUID applicationId, UUID letterId);

    StoredLetter create(UUID owner, UUID applicationId, UUID requestId, long preparationRevision, OffsetDateTime now);

    StoredLetter saveAnswers(
            UUID owner,
            UUID applicationId,
            UUID letterId,
            long revision,
            Map<UUID, String> answers,
            OffsetDateTime now
    );

    StoredLetter confirm(
            UUID owner,
            UUID applicationId,
            UUID letterId,
            long revision,
            Map<UUID, String> answers,
            OffsetDateTime now
    );

    StoredLetter fork(
            UUID owner,
            UUID applicationId,
            UUID letterId,
            UUID requestId,
            OffsetDateTime now
    );
}
