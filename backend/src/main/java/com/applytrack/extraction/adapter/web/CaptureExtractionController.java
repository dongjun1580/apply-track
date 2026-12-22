package com.applytrack.extraction.adapter.web;

import com.applytrack.auth.application.port.in.CurrentUser;
import com.applytrack.extraction.application.CaptureExtractionOperations;
import com.applytrack.extraction.application.CaptureExtractionPage;
import com.applytrack.extraction.application.CaptureHistoryPage;
import com.applytrack.extraction.application.CaptureExtractionPreview;
import com.applytrack.extraction.application.CaptureExtractionView;
import com.applytrack.extraction.application.CreateExtractionInput;
import com.applytrack.extraction.application.ExtractionFailure;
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
@RequestMapping("/api/applications/{applicationId}/preparation")
public class CaptureExtractionController {
    private final CaptureExtractionOperations extractions;
    private final CurrentUser user;

    public CaptureExtractionController(CaptureExtractionOperations extractions, CurrentUser user) {
        this.extractions = extractions;
        this.user = user;
    }

    @PostMapping("/captures/{captureId}/extractions")
    public ResponseEntity<CaptureExtractionView> create(
            @PathVariable UUID applicationId,
            @PathVariable UUID captureId,
            @RequestBody CreateExtractionRequest body,
            HttpServletRequest request
    ) {
        CaptureExtractionQueryParser.requireNoQuery(request);
        if (body == null) {
            throw new ExtractionFailure.Invalid();
        }
        var result = extractions.request(
                user.requireUserId(),
                applicationId,
                captureId,
                new CreateExtractionInput(body.requestId(), body.retryOf())
        );
        return result.created()
                ? ResponseEntity.accepted().body(result.view())
                : ResponseEntity.ok(result.view());
    }

    @GetMapping("/capture-history")
    public CaptureHistoryPage history(@PathVariable UUID applicationId, HttpServletRequest request) {
        var query = CaptureExtractionQueryParser.parseHistory(request);
        return extractions.history(user.requireUserId(), applicationId, query.page(), query.size());
    }

    @GetMapping("/extractions")
    public CaptureExtractionPage list(@PathVariable UUID applicationId, HttpServletRequest request) {
        var query = CaptureExtractionQueryParser.parseList(request);
        return extractions.list(
                user.requireUserId(),
                applicationId,
                query.captureId(),
                query.page(),
                query.size()
        );
    }

    @GetMapping("/extractions/{id}")
    public CaptureExtractionView get(
            @PathVariable UUID applicationId,
            @PathVariable UUID id,
            HttpServletRequest request
    ) {
        CaptureExtractionQueryParser.requireNoQuery(request);
        return extractions.get(user.requireUserId(), applicationId, id);
    }

    @GetMapping("/extractions/{id}/preview")
    public CaptureExtractionPreview preview(
            @PathVariable UUID applicationId,
            @PathVariable UUID id,
            HttpServletRequest request
    ) {
        var query = CaptureExtractionQueryParser.parsePreview(request);
        return extractions.preview(user.requireUserId(), applicationId, id, query.page(), query.size());
    }

    @ExceptionHandler({
            HttpMessageNotReadableException.class,
            MethodArgumentTypeMismatchException.class
    })
    public ResponseEntity<ProblemDetail> invalidRequest() {
        return CaptureExtractionErrorResponses.from(new ExtractionFailure.Invalid());
    }

    @ExceptionHandler({
            ExtractionFailure.Invalid.class,
            ExtractionFailure.MissingApplication.class,
            ExtractionFailure.MissingCapture.class,
            ExtractionFailure.MissingExtraction.class,
            ExtractionFailure.RequestConflict.class,
            ExtractionFailure.InProgress.class,
            ExtractionFailure.InvalidRetry.class,
            ExtractionFailure.NotReady.class,
            ExtractionFailure.Closed.class,
            ExtractionFailure.RateLimited.class,
            ExtractionFailure.Unavailable.class,
            ExtractionFailure.LimitExceeded.class
    })
    public ResponseEntity<ProblemDetail> error(RuntimeException error) {
        return CaptureExtractionErrorResponses.from(error);
    }
}
