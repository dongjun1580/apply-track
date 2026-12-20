package com.applytrack.preparation.adapter.web;

import com.applytrack.auth.application.port.in.CurrentUser;
import com.applytrack.preparation.application.CaptureCreated;
import com.applytrack.preparation.application.CaptureInput;
import com.applytrack.preparation.application.PreparationFailure;
import com.applytrack.preparation.application.PreparationOperations;
import com.applytrack.preparation.application.PreparationView;
import com.applytrack.preparation.application.QuestionInput;
import com.applytrack.preparation.application.ReplaceQuestionsInput;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestController
@RequestMapping("/api/applications/{applicationId}/preparation")
public class PreparationController {
    private final PreparationOperations preparations;
    private final CurrentUser user;

    public PreparationController(PreparationOperations preparations, CurrentUser user) {
        this.preparations = preparations;
        this.user = user;
    }

    @GetMapping
    public PreparationView get(@PathVariable UUID applicationId) {
        return preparations.get(user.requireUserId(), applicationId);
    }

    @PostMapping("/captures")
    public ResponseEntity<CaptureCreated> addCapture(
            @PathVariable UUID applicationId,
            @RequestBody CaptureRequest body
    ) {
        if (body == null) {
            throw new PreparationFailure.Invalid();
        }
        var created = preparations.addCapture(user.requireUserId(), applicationId, new CaptureInput(
                body.requestId(), body.fileId(), body.revision()));
        return ResponseEntity.created(URI.create(
                "/api/applications/" + applicationId + "/preparation/captures/" + created.captureId()))
                .body(created);
    }

    @DeleteMapping("/captures/{captureId}")
    public PreparationView hideCapture(
            @PathVariable UUID applicationId,
            @PathVariable UUID captureId,
            @RequestParam Long revision
    ) {
        return preparations.hideCapture(user.requireUserId(), applicationId, captureId, revision);
    }

    @PutMapping("/questions")
    public PreparationView replaceQuestions(
            @PathVariable UUID applicationId,
            @RequestBody ReplaceQuestionsRequest body
    ) {
        if (body == null) {
            throw new PreparationFailure.Invalid();
        }
        List<QuestionInput> questions = body.questions() == null
                ? null
                : body.questions().stream().map(this::toInput).toList();
        return preparations.replaceQuestions(
                user.requireUserId(),
                applicationId,
                new ReplaceQuestionsInput(body.revision(), questions)
        );
    }

    private QuestionInput toInput(QuestionRequest question) {
        if (question == null) {
            throw new PreparationFailure.Invalid();
        }
        return new QuestionInput(
                question.id(),
                question.prompt(),
                question.limitValue(),
                question.limitUnit(),
                question.spacePolicy(),
                question.confirmed()
        );
    }

    @ExceptionHandler({
            HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class,
            MissingServletRequestParameterException.class
    })
    public ResponseEntity<ProblemDetail> invalidRequest() {
        return PreparationErrorResponses.from(new PreparationFailure.Invalid());
    }

    @ExceptionHandler({
            PreparationFailure.Invalid.class,
            PreparationFailure.MissingApplication.class,
            PreparationFailure.MissingCapture.class,
            PreparationFailure.RequestConflict.class,
            PreparationFailure.RevisionConflict.class,
            PreparationFailure.Closed.class,
            PreparationFailure.CaptureLimitReached.class,
            PreparationFailure.CaptureExists.class
    })
    public ResponseEntity<ProblemDetail> error(RuntimeException error) {
        return PreparationErrorResponses.from(error);
    }
}
