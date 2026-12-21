package com.applytrack.extraction.adapter.web;

import com.applytrack.auth.application.port.in.CurrentUser;
import com.applytrack.extraction.application.CreateExtractionInput;
import com.applytrack.extraction.application.ExtractionFailure;
import com.applytrack.extraction.application.ExtractionOperations;
import com.applytrack.extraction.application.ExtractionPage;
import com.applytrack.extraction.application.ExtractionView;
import jakarta.servlet.http.HttpServletRequest;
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
@RequestMapping("/api/document-versions/{versionId}/extractions")
public class DocumentVersionExtractionController {
    private final ExtractionOperations extractions;
    private final CurrentUser user;

    public DocumentVersionExtractionController(ExtractionOperations extractions, CurrentUser user) {
        this.extractions = extractions;
        this.user = user;
    }

    @PostMapping
    public ResponseEntity<ExtractionView> create(
            @PathVariable UUID versionId,
            @RequestBody CreateExtractionRequest body,
            HttpServletRequest request
    ) {
        ExtractionQueryParser.requireNoQuery(request);
        if (body == null) {
            throw new ExtractionFailure.Invalid();
        }
        var result = extractions.request(
                user.requireUserId(),
                versionId,
                new CreateExtractionInput(body.requestId(), body.retryOf())
        );
        return result.created()
                ? ResponseEntity.accepted().body(result.view())
                : ResponseEntity.ok(result.view());
    }

    @GetMapping
    public ExtractionPage list(@PathVariable UUID versionId, HttpServletRequest request) {
        var query = ExtractionQueryParser.parseList(request);
        return extractions.list(user.requireUserId(), versionId, query.page(), query.size());
    }

    @ExceptionHandler({
            HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class
    })
    public ResponseEntity<ProblemDetail> invalidRequest() {
        return ExtractionErrorResponses.from(new ExtractionFailure.Invalid());
    }

    @ExceptionHandler({
            ExtractionFailure.Invalid.class,
            ExtractionFailure.MissingVersion.class,
            ExtractionFailure.MissingExtraction.class,
            ExtractionFailure.RequestConflict.class,
            ExtractionFailure.InProgress.class,
            ExtractionFailure.InvalidRetry.class,
            ExtractionFailure.RateLimited.class,
            ExtractionFailure.Unavailable.class
    })
    public ResponseEntity<ProblemDetail> error(RuntimeException error) {
        return ExtractionErrorResponses.from(error);
    }
}
