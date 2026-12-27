package com.applytrack.lettergeneration.application;

import com.applytrack.files.application.ReadyFileQuery;
import java.util.List;

public final class LetterGenerationViews {
    private LetterGenerationViews() {
    }

    public static LetterGenerationView view(StoredLetterGeneration stored, ReadyFileQuery files) {
        List<LetterGenerationInputView> inputs = stored.inputs().stream()
                .map(input -> new LetterGenerationInputView(
                        input.kind(),
                        input.documentId(),
                        input.documentVersionId(),
                        input.versionNo(),
                        input.documentTitle(),
                        input.extractionId(),
                        input.reviewRevision(),
                        files.requireReady(stored.ownerId(), input.fileId())
                ))
                .toList();
        LetterGenerationCandidateView candidate = "SUCCEEDED".equals(stored.status())
                ? new LetterGenerationCandidateView(stored.candidateWarnings(), stored.answers().stream()
                        .map(answer -> new LetterGenerationCandidateAnswerView(
                                answer.questionId(), answer.text(), answer.usedSourceKinds()))
                        .toList())
                : null;
        return new LetterGenerationView(
                stored.id(),
                stored.applicationId(),
                stored.status(),
                stored.applicationRevision(),
                stored.preparationRevision(),
                stored.policyVersion(),
                stored.retryOf(),
                stored.providerName(),
                stored.modelName(),
                stored.failureCode(),
                stored.posting(),
                inputs,
                stored.questions(),
                candidate,
                stored.importedLetterId(),
                stored.createdAt(),
                stored.startedAt(),
                stored.completedAt(),
                stored.reviewedTransmissionText()
        );
    }
}
