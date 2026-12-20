package com.applytrack.preparationsources.adapter.web;

import com.applytrack.auth.application.port.in.CurrentUser;
import com.applytrack.preparationsources.application.ReplaceSourcesInput;
import com.applytrack.preparationsources.application.SourceChoice;
import com.applytrack.preparationsources.application.SourceSelectionFailure;
import com.applytrack.preparationsources.application.SourceSelectionOperations;
import com.applytrack.preparationsources.application.SourceSelectionView;
import java.util.List;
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
@RequestMapping("/api/applications/{applicationId}/preparation/sources")
public class SourceSelectionController {
    private final SourceSelectionOperations sources;
    private final CurrentUser user;

    public SourceSelectionController(SourceSelectionOperations sources, CurrentUser user) {
        this.sources = sources;
        this.user = user;
    }

    @GetMapping
    public SourceSelectionView get(@PathVariable UUID applicationId) {
        return sources.get(user.requireUserId(), applicationId);
    }

    @PutMapping
    public SourceSelectionView replace(
            @PathVariable UUID applicationId,
            @RequestBody ReplaceSourcesRequest body
    ) {
        if (body == null) {
            throw new SourceSelectionFailure.Invalid();
        }
        List<SourceChoice> choices = body.sources() == null
                ? null
                : body.sources().stream().map(this::toChoice).toList();
        return sources.replace(
                user.requireUserId(),
                applicationId,
                new ReplaceSourcesInput(body.revision(), choices)
        );
    }

    private SourceChoice toChoice(SourceChoiceRequest source) {
        if (source == null) {
            throw new SourceSelectionFailure.Invalid();
        }
        return new SourceChoice(source.kind(), source.documentVersionId());
    }

    @ExceptionHandler({
            HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class
    })
    public ResponseEntity<ProblemDetail> invalidRequest() {
        return SourceSelectionErrorResponses.from(new SourceSelectionFailure.Invalid());
    }

    @ExceptionHandler({
            SourceSelectionFailure.Invalid.class,
            SourceSelectionFailure.MissingApplication.class,
            SourceSelectionFailure.MissingVersion.class,
            SourceSelectionFailure.RevisionConflict.class,
            SourceSelectionFailure.Closed.class
    })
    public ResponseEntity<ProblemDetail> error(RuntimeException error) {
        return SourceSelectionErrorResponses.from(error);
    }
}
