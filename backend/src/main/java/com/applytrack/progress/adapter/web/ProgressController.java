package com.applytrack.progress.adapter.web;

import com.applytrack.auth.application.port.in.CurrentUser;
import com.applytrack.progress.application.ProgressFailure;
import com.applytrack.progress.application.ProgressOperations;
import com.applytrack.progress.application.ProgressView;
import com.applytrack.progress.application.UpdateProgressInput;
import java.util.UUID;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestController
@RequestMapping("/api/applications/{applicationId}/progress")
public class ProgressController {
    private final ProgressOperations progress;
    private final CurrentUser user;

    public ProgressController(ProgressOperations progress, CurrentUser user) {
        this.progress = progress;
        this.user = user;
    }

    @GetMapping
    public ProgressView get(@PathVariable UUID applicationId) {
        return progress.getProgress(user.requireUserId(), applicationId);
    }

    @PutMapping
    public ProgressView update(@PathVariable UUID applicationId, @RequestBody UpdateProgressRequest body) {
        if (body == null) {
            throw new ProgressFailure.InvalidProgress();
        }
        return progress.updateOverall(
                user.requireUserId(),
                applicationId,
                new UpdateProgressInput(body.revision(), body.overallStatus())
        );
    }

    @ExceptionHandler({
            HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class
    })
    public ResponseEntity<ProblemDetail> invalidRequest() {
        return ProgressErrorResponses.from(new ProgressFailure.InvalidProgress());
    }

    @ExceptionHandler({
            ProgressFailure.InvalidProgress.class,
            ProgressFailure.MissingApplication.class,
            ProgressFailure.RevisionConflict.class,
            ProgressFailure.NotSubmitted.class
    })
    public ResponseEntity<ProblemDetail> error(RuntimeException error) {
        return ProgressErrorResponses.from(error);
    }
}
