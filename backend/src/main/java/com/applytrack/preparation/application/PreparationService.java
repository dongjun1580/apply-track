package com.applytrack.preparation.application;

import com.applytrack.extraction.application.parser.CaptureOcrProvider;
import com.applytrack.files.application.ReadyFileQuery;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

public final class PreparationService implements PreparationOperations {
    private final PreparationStore store;
    private final ReadyFileQuery files;
    private final CaptureOcrProvider ocr;
    private final boolean extractionEnabled;

    public PreparationService(PreparationStore store, ReadyFileQuery files) {
        this(store, files, null, false);
    }

    public PreparationService(
            PreparationStore store,
            ReadyFileQuery files,
            CaptureOcrProvider ocr,
            boolean extractionEnabled
    ) {
        this.store = Objects.requireNonNull(store, "Preparation store is required");
        this.files = Objects.requireNonNull(files, "Ready file query is required");
        this.ocr = ocr;
        this.extractionEnabled = extractionEnabled;
    }

    public PreparationView get(UUID owner, UUID applicationId) {
        return view(store.visible(owner, applicationId));
    }

    public CaptureCreated addCapture(UUID owner, UUID applicationId, CaptureInput input) {
        if (input == null || applicationId == null) {
            throw new PreparationFailure.Invalid();
        }
        store.visible(owner, applicationId);
        var created = store.addCapture(owner, applicationId, input);
        return new CaptureCreated(created.captureId(), view(created.preparation()));
    }

    public PreparationView hideCapture(UUID owner, UUID applicationId, UUID captureId, Long revision) {
        if (applicationId == null || captureId == null || revision == null || revision < 0) {
            throw new PreparationFailure.Invalid();
        }
        return view(store.hideCapture(owner, applicationId, captureId, revision));
    }

    public PreparationView replaceQuestions(UUID owner, UUID applicationId, ReplaceQuestionsInput input) {
        if (input == null || applicationId == null) {
            throw new PreparationFailure.Invalid();
        }
        return view(store.replaceQuestions(owner, applicationId, input));
    }

    private PreparationView view(StoredPreparation stored) {
        List<CaptureView> captures = stored.captures().stream()
                .map(capture -> new CaptureView(
                        capture.id(),
                        capture.position(),
                        files.requireReady(capture.ownerId(), capture.fileId()),
                        capture.createdAt()
                ))
                .toList();
        List<QuestionView> questions = stored.questions().stream()
                .map(question -> new QuestionView(
                        question.id(),
                        question.position(),
                        question.prompt(),
                        question.limitValue(),
                        question.limitUnit(),
                        question.spacePolicy(),
                        question.confirmed()
                ))
                .toList();
        return new PreparationView(
                stored.applicationId(),
                stored.submissionStatus(),
                stored.revision(),
                extractionEnabled && ocr != null && ocr.available(),
                captures,
                questions
        );
    }
}
