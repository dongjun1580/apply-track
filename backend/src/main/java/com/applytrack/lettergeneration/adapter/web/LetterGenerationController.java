package com.applytrack.lettergeneration.adapter.web;

import com.applytrack.auth.application.port.in.CurrentUser;
import com.applytrack.files.application.FileFailure;
import com.applytrack.lettergeneration.application.CreateLetterGenerationInput;
import com.applytrack.lettergeneration.application.ImportLetterGenerationInput;
import com.applytrack.lettergeneration.application.LetterGenerationCapabilityView;
import com.applytrack.lettergeneration.application.LetterGenerationFailure;
import com.applytrack.lettergeneration.application.LetterGenerationInputRef;
import com.applytrack.lettergeneration.application.LetterGenerationOperations;
import com.applytrack.lettergeneration.application.LetterGenerationPage;
import com.applytrack.lettergeneration.application.LetterGenerationSummary;
import com.applytrack.lettergeneration.application.LetterGenerationView;
import com.applytrack.letters.application.LetterFailure;
import com.applytrack.letters.application.LetterView;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestController
@RequestMapping("/api/applications/{applicationId}/letter-generations")
public class LetterGenerationController {
    private final LetterGenerationOperations generations;
    private final CurrentUser user;

    public LetterGenerationController(LetterGenerationOperations generations, CurrentUser user) {
        this.generations = generations;
        this.user = user;
    }

    @PostMapping
    public ResponseEntity<LetterGenerationView> create(
            @PathVariable UUID applicationId,
            @RequestBody CreateLetterGenerationRequest body,
            HttpServletRequest request
    ) {
        LetterGenerationQueryParser.requireNoQuery(request);
        if (body == null) {
            throw new LetterGenerationFailure.Invalid();
        }
        List<LetterGenerationInputRef> inputs = body.inputs() == null
                ? null
                : body.inputs().stream().map(this::toRef).toList();
        var result = generations.request(
                user.requireUserId(),
                applicationId,
                new CreateLetterGenerationInput(
                        body.requestId(),
                        body.applicationRevision(),
                        body.preparationRevision(),
                        inputs,
                        body.incompleteSourceAcknowledged(),
                        body.externalTransmissionConfirmed(),
                        body.policyVersion(),
                        body.retryOf(),
                        body.possibleDuplicateCostAcknowledged(),
                        body.expectedProviderNameValue(),
                        body.expectedModelNameValue(),
                        body.reviewedTransmission()
                )
        );
        return result.created()
                ? ResponseEntity.accepted().body(result.view())
                : ResponseEntity.ok(result.view());
    }

    @GetMapping("/capability")
    public LetterGenerationCapabilityView capability(
            @PathVariable UUID applicationId,
            HttpServletRequest request
    ) {
        LetterGenerationQueryParser.requireNoQuery(request);
        return generations.capability(user.requireUserId(), applicationId);
    }

    @GetMapping
    public LetterGenerationPage<LetterGenerationSummary> list(
            @PathVariable UUID applicationId,
            HttpServletRequest request
    ) {
        var query = LetterGenerationQueryParser.parseList(request);
        return generations.list(user.requireUserId(), applicationId, query.page(), query.size());
    }

    @GetMapping("/{jobId}")
    public LetterGenerationView get(
            @PathVariable UUID applicationId,
            @PathVariable UUID jobId,
            HttpServletRequest request
    ) {
        LetterGenerationQueryParser.requireNoQuery(request);
        return generations.get(user.requireUserId(), applicationId, jobId);
    }

    @PostMapping("/{jobId}/import")
    public ResponseEntity<LetterView> importCandidate(
            @PathVariable UUID applicationId,
            @PathVariable UUID jobId,
            @RequestBody ImportLetterGenerationRequest body,
            HttpServletRequest request
    ) {
        LetterGenerationQueryParser.requireNoQuery(request);
        if (body == null) {
            throw new LetterGenerationFailure.Invalid();
        }
        var result = generations.importCandidate(
                user.requireUserId(),
                applicationId,
                jobId,
                new ImportLetterGenerationInput(body.requestId())
        );
        return ResponseEntity.status(result.created() ? 201 : 200).body(result.letter());
    }

    private LetterGenerationInputRef toRef(CreateLetterGenerationRequest.LetterGenerationInputRequest input) {
        if (input == null) {
            throw new LetterGenerationFailure.Invalid();
        }
        return new LetterGenerationInputRef(
                input.kind(),
                input.documentVersionId(),
                input.extractionId(),
                input.reviewRevision()
        );
    }

    @ExceptionHandler({
            HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class
    })
    public ResponseEntity<ProblemDetail> invalidRequest() {
        return LetterGenerationErrorResponses.from(new LetterGenerationFailure.Invalid());
    }

    @ExceptionHandler({
            LetterGenerationFailure.Invalid.class,
            LetterGenerationFailure.PrivacyReviewRequired.class,
            LetterGenerationFailure.ConsentRequired.class,
            LetterGenerationFailure.MissingApplication.class,
            LetterGenerationFailure.MissingExtraction.class,
            LetterGenerationFailure.MissingJob.class,
            LetterGenerationFailure.RequestConflict.class,
            LetterGenerationFailure.PolicyChanged.class,
            LetterGenerationFailure.RevisionConflict.class,
            LetterGenerationFailure.Closed.class,
            LetterGenerationFailure.QuestionsNotConfirmed.class,
            LetterGenerationFailure.SourceRequired.class,
            LetterGenerationFailure.SourceTextMissing.class,
            LetterGenerationFailure.InputTooLarge.class,
            LetterGenerationFailure.InProgress.class,
            LetterGenerationFailure.RateLimited.class,
            LetterGenerationFailure.InvalidRetry.class,
            LetterGenerationFailure.Unavailable.class,
            LetterGenerationFailure.Stale.class,
            LetterGenerationFailure.NotSucceeded.class,
            LetterFailure.MissingApplication.class,
            LetterFailure.MissingLetter.class,
            FileFailure.class
    })
    public ResponseEntity<ProblemDetail> error(RuntimeException error) {
        return LetterGenerationErrorResponses.from(error);
    }
}
