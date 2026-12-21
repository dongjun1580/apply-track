package com.applytrack.progress.adapter.web;

import com.applytrack.auth.application.port.in.CurrentUser;
import com.applytrack.progress.application.CreateStageInput;
import com.applytrack.progress.application.ProgressFailure;
import com.applytrack.progress.application.ProgressOperations;
import com.applytrack.progress.application.StagePage;
import com.applytrack.progress.application.StageView;
import com.applytrack.progress.application.UpdateStageInput;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.util.UUID;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

@RestController
@RequestMapping("/api/applications/{applicationId}/stages")
public class StageController {
    private final ProgressOperations progress;
    private final CurrentUser user;

    public StageController(ProgressOperations progress, CurrentUser user) {
        this.progress = progress;
        this.user = user;
    }

    @GetMapping
    public StagePage list(@PathVariable UUID applicationId, HttpServletRequest request) {
        var query = StagePageQueryParser.parse(request);
        return progress.listStages(user.requireUserId(), applicationId, query.page(), query.size());
    }

    @PostMapping
    public ResponseEntity<StageView> create(
            @PathVariable UUID applicationId,
            @RequestBody CreateStageRequest body
    ) {
        if (body == null) {
            throw new ProgressFailure.InvalidStage();
        }
        var view = progress.createStage(
                user.requireUserId(),
                applicationId,
                new CreateStageInput(body.requestId(), body.kind(), body.title(), body.result())
        );
        return ResponseEntity.created(URI.create(
                "/api/applications/" + applicationId + "/stages/" + view.id())).body(view);
    }

    @PutMapping("/{stageId}")
    public StageView update(
            @PathVariable UUID applicationId,
            @PathVariable UUID stageId,
            @RequestBody UpdateStageRequest body
    ) {
        if (body == null) {
            throw new ProgressFailure.InvalidStage();
        }
        return progress.updateStage(
                user.requireUserId(),
                applicationId,
                stageId,
                new UpdateStageInput(body.revision(), body.kind(), body.title(), body.result())
        );
    }

    @DeleteMapping("/{stageId}")
    public ResponseEntity<Void> hide(
            @PathVariable UUID applicationId,
            @PathVariable UUID stageId,
            HttpServletRequest request
    ) {
        progress.hideStage(
                user.requireUserId(),
                applicationId,
                stageId,
                StageRevisionQueryParser.parse(request)
        );
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler({
            HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class
    })
    public ResponseEntity<ProblemDetail> invalidRequest() {
        return ProgressErrorResponses.from(new ProgressFailure.InvalidStage());
    }

    @ExceptionHandler({
            ProgressFailure.InvalidStage.class,
            ProgressFailure.MissingApplication.class,
            ProgressFailure.MissingStage.class,
            ProgressFailure.RequestConflict.class,
            ProgressFailure.RevisionConflict.class,
            ProgressFailure.NotSubmitted.class
    })
    public ResponseEntity<ProblemDetail> error(RuntimeException error) {
        return ProgressErrorResponses.from(error);
    }
}
