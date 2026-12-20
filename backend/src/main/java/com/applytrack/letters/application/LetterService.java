package com.applytrack.letters.application;

import com.applytrack.files.application.ReadyFileQuery;
import com.applytrack.letters.domain.LetterLimits;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;

public final class LetterService implements LetterOperations {
    private final LetterStore store;
    private final ReadyFileQuery files;
    private final Clock clock;

    public LetterService(LetterStore store, ReadyFileQuery files, Clock clock) {
        this.store = Objects.requireNonNull(store, "Letter store is required");
        this.files = Objects.requireNonNull(files, "Ready file query is required");
        this.clock = Objects.requireNonNull(clock, "Clock is required");
    }

    public LetterPage<LetterSummary> list(UUID owner, UUID applicationId, int page, int size) {
        if (applicationId == null || page < 0 || size < 1 || size > LetterLimits.MAX_PAGE_SIZE) {
            throw new LetterFailure.Invalid();
        }
        return store.list(owner, applicationId, page, size);
    }

    public LetterView get(UUID owner, UUID applicationId, UUID letterId) {
        if (applicationId == null || letterId == null) {
            throw new LetterFailure.Invalid();
        }
        return view(store.get(owner, applicationId, letterId));
    }

    public LetterView create(UUID owner, UUID applicationId, CreateLetterInput input) {
        if (applicationId == null || input == null) {
            throw new LetterFailure.Invalid();
        }
        return view(store.create(owner, applicationId, input.requestId(), input.preparationRevision(), nowMicros()));
    }

    public LetterView saveAnswers(UUID owner, UUID applicationId, UUID letterId, SaveAnswersInput input) {
        if (applicationId == null || letterId == null || input == null) {
            throw new LetterFailure.Invalid();
        }
        Map<UUID, String> answers = new LinkedHashMap<>();
        for (AnswerInput answer : input.answers()) {
            answers.put(answer.questionId(), answer.text());
        }
        return view(store.saveAnswers(owner, applicationId, letterId, input.revision(), answers, nowMicros()));
    }

    public LetterView confirm(UUID owner, UUID applicationId, UUID letterId, ConfirmLetterInput input) {
        if (applicationId == null || letterId == null || input == null) {
            throw new LetterFailure.Invalid();
        }
        Map<UUID, String> answers = new LinkedHashMap<>();
        for (AnswerInput answer : input.answers()) {
            answers.put(answer.questionId(), answer.text());
        }
        return view(store.confirm(owner, applicationId, letterId, input.revision(), answers, nowMicros()));
    }

    public LetterView fork(UUID owner, UUID applicationId, UUID letterId, ForkLetterInput input) {
        if (applicationId == null || letterId == null || input == null) {
            throw new LetterFailure.Invalid();
        }
        return view(store.fork(owner, applicationId, letterId, input.requestId(), nowMicros()));
    }

    private LetterView view(StoredLetter stored) {
        List<LetterInputView> inputs = stored.inputs().stream()
                .map(input -> new LetterInputView(
                        input.kind(),
                        input.documentId(),
                        input.documentVersionId(),
                        input.versionNo(),
                        input.documentTitle(),
                        files.requireReady(stored.ownerId(), input.fileId())
                ))
                .toList();
        return new LetterView(
                stored.id(),
                stored.applicationId(),
                stored.origin(),
                stored.status(),
                stored.confirmedAt(),
                stored.parentLetterId(),
                stored.revision(),
                stored.preparationRevision(),
                stored.posting(),
                inputs,
                stored.answers(),
                stored.createdAt(),
                stored.updatedAt()
        );
    }

    private OffsetDateTime nowMicros() {
        return OffsetDateTime.ofInstant(clock.instant().truncatedTo(ChronoUnit.MICROS), ZoneOffset.UTC);
    }
}
