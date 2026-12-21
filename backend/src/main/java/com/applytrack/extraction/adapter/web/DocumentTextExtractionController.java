package com.applytrack.extraction.adapter.web;

import com.applytrack.auth.application.port.in.CurrentUser;
import com.applytrack.extraction.application.ExtractionFailure;
import com.applytrack.extraction.application.ExtractionOperations;
import com.applytrack.extraction.application.ExtractionPreview;
import com.applytrack.extraction.application.ExtractionView;
import com.applytrack.extraction.application.ReviewExtractionInput;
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
@RequestMapping("/api/extractions")
public class DocumentTextExtractionController {
    private final ExtractionOperations extractions;
    private final CurrentUser user;

    public DocumentTextExtractionController(ExtractionOperations extractions, CurrentUser user) {
        this.extractions = extractions;
        this.user = user;
    }

    @GetMapping("/{id}")
    public ExtractionView get(@PathVariable UUID id, HttpServletRequest request) {
        ExtractionQueryParser.requireNoQuery(request);
        return extractions.get(user.requireUserId(), id);
    }

    @GetMapping("/{id}/preview")
    public ExtractionPreview preview(@PathVariable UUID id, HttpServletRequest request) {
        var query = ExtractionQueryParser.parsePreview(request);
        return extractions.preview(user.requireUserId(), id, query.page(), query.size());
    }

    @PostMapping("/{id}/review")
    public ExtractionView review(
            @PathVariable UUID id,
            @RequestBody ReviewExtractionRequest body,
            HttpServletRequest request
    ) {
        ExtractionQueryParser.requireNoQuery(request);
        if (body == null) {
            throw new ExtractionFailure.Invalid();
        }
        return extractions.review(
                user.requireUserId(),
                id,
                new ReviewExtractionInput(body.revision(), body.reviewed())
        );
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
            ExtractionFailure.MissingExtraction.class,
            ExtractionFailure.NotReady.class,
            ExtractionFailure.NotSucceeded.class,
            ExtractionFailure.RevisionConflict.class
    })
    public ResponseEntity<ProblemDetail> error(RuntimeException error) {
        return ExtractionErrorResponses.from(error);
    }
}
