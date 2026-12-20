package com.applytrack.letters.adapter.web;

import com.applytrack.auth.application.port.in.CurrentUser;
import com.applytrack.files.application.FileFailure;
import com.applytrack.letters.application.AnswerInput;
import com.applytrack.letters.application.ConfirmLetterInput;
import com.applytrack.letters.application.CreateLetterInput;
import com.applytrack.letters.application.ForkLetterInput;
import com.applytrack.letters.application.LetterFailure;
import com.applytrack.letters.application.LetterOperations;
import com.applytrack.letters.application.LetterPage;
import com.applytrack.letters.application.LetterSummary;
import com.applytrack.letters.application.LetterView;
import com.applytrack.letters.application.SaveAnswersInput;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MissingServletRequestParameterException;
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
@RequestMapping("/api/applications/{applicationId}/letters")
public class LetterController {
    private final LetterOperations letters;
    private final CurrentUser user;

    public LetterController(LetterOperations letters, CurrentUser user) {
        this.letters = letters;
        this.user = user;
    }

    @GetMapping
    public LetterPage<LetterSummary> list(
            @PathVariable UUID applicationId,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return letters.list(user.requireUserId(), applicationId, page, size);
    }

    @PostMapping
    public ResponseEntity<LetterView> create(
            @PathVariable UUID applicationId,
            @RequestBody CreateLetterRequest body
    ) {
        if (body == null) {
            throw new LetterFailure.Invalid();
        }
        var view = letters.create(
                user.requireUserId(),
                applicationId,
                new CreateLetterInput(body.requestId(), body.preparationRevision())
        );
        return ResponseEntity.created(URI.create(
                "/api/applications/" + applicationId + "/letters/" + view.id())).body(view);
    }

    @GetMapping("/{letterId}")
    public LetterView get(@PathVariable UUID applicationId, @PathVariable UUID letterId) {
        return letters.get(user.requireUserId(), applicationId, letterId);
    }

    @PutMapping("/{letterId}/answers")
    public LetterView saveAnswers(
            @PathVariable UUID applicationId,
            @PathVariable UUID letterId,
            @RequestBody SaveAnswersRequest body
    ) {
        if (body == null) {
            throw new LetterFailure.Invalid();
        }
        List<AnswerInput> answers = body.answers() == null
                ? null
                : body.answers().stream().map(this::toInput).toList();
        return letters.saveAnswers(
                user.requireUserId(),
                applicationId,
                letterId,
                new SaveAnswersInput(body.revision(), answers)
        );
    }

    @PostMapping("/{letterId}/confirmation")
    public LetterView confirm(
            @PathVariable UUID applicationId,
            @PathVariable UUID letterId,
            @RequestBody ConfirmLetterRequest body
    ) {
        if (body == null) {
            throw new LetterFailure.Invalid();
        }
        List<AnswerInput> answers = body.answers() == null
                ? null
                : body.answers().stream().map(this::toInput).toList();
        return letters.confirm(
                user.requireUserId(),
                applicationId,
                letterId,
                new ConfirmLetterInput(body.revision(), answers, body.reviewed(), body.siteLimitsReviewed())
        );
    }

    @PostMapping("/{letterId}/fork")
    public ResponseEntity<LetterView> fork(
            @PathVariable UUID applicationId,
            @PathVariable UUID letterId,
            @RequestBody ForkLetterRequest body
    ) {
        if (body == null) {
            throw new LetterFailure.Invalid();
        }
        var view = letters.fork(
                user.requireUserId(),
                applicationId,
                letterId,
                new ForkLetterInput(body.requestId())
        );
        return ResponseEntity.created(URI.create(
                "/api/applications/" + applicationId + "/letters/" + view.id())).body(view);
    }

    private AnswerInput toInput(AnswerRequest answer) {
        if (answer == null) {
            throw new LetterFailure.Invalid();
        }
        return new AnswerInput(answer.questionId(), answer.text());
    }

    @ExceptionHandler({
            HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class,
            MissingServletRequestParameterException.class
    })
    public ResponseEntity<ProblemDetail> invalidRequest() {
        return LetterErrorResponses.from(new LetterFailure.Invalid());
    }

    @ExceptionHandler({
            LetterFailure.Invalid.class,
            LetterFailure.MissingApplication.class,
            LetterFailure.MissingLetter.class,
            LetterFailure.RequestConflict.class,
            LetterFailure.RevisionConflict.class,
            LetterFailure.Closed.class,
            LetterFailure.QuestionsNotConfirmed.class,
            LetterFailure.Confirmed.class,
            LetterFailure.NotConfirmed.class,
            LetterFailure.AnswerLimitExceeded.class,
            FileFailure.class
    })
    public ResponseEntity<ProblemDetail> error(RuntimeException error) {
        return LetterErrorResponses.from(error);
    }
}
