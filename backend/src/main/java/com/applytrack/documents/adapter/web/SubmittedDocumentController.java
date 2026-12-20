package com.applytrack.documents.adapter.web;

import com.applytrack.auth.application.port.in.CurrentUser;
import com.applytrack.documents.application.DocumentFailure;
import com.applytrack.documents.application.DocumentOperations;
import com.applytrack.documents.application.SubmitDocumentInput;
import com.applytrack.documents.application.SubmittedDocumentList;
import com.applytrack.documents.application.SubmittedDocumentView;
import java.net.URI;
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

@RestController
@RequestMapping("/api/applications/{applicationId}/submitted-documents")
public class SubmittedDocumentController {
    private final DocumentOperations documents;
    private final CurrentUser user;

    public SubmittedDocumentController(DocumentOperations documents, CurrentUser user) {
        this.documents = documents;
        this.user = user;
    }

    @GetMapping
    public SubmittedDocumentList list(@PathVariable UUID applicationId) {
        return documents.listSubmitted(user.requireUserId(), applicationId);
    }

    @PostMapping
    public ResponseEntity<SubmittedDocumentView> submit(
            @PathVariable UUID applicationId,
            @RequestBody SubmitDocumentRequest body
    ) {
        if (body == null) {
            throw new DocumentFailure.Invalid();
        }
        var view = documents.submit(user.requireUserId(), applicationId, new SubmitDocumentInput(
                body.requestId(), body.kind(), body.documentVersionId(), body.fileId(), body.letterVersionId()));
        return ResponseEntity.created(URI.create(
                "/api/applications/" + applicationId + "/submitted-documents")).body(view);
    }

    @ExceptionHandler({HttpMessageNotReadableException.class,
            org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class})
    public ResponseEntity<ProblemDetail> invalidJson() {
        return DocumentErrorResponses.from(new DocumentFailure.Invalid());
    }

    @ExceptionHandler({
            DocumentFailure.Invalid.class,
            DocumentFailure.MissingDocument.class,
            DocumentFailure.MissingVersion.class,
            DocumentFailure.MissingApplication.class,
            DocumentFailure.RequestConflict.class,
            DocumentFailure.ApplicationNotSubmitted.class,
            DocumentFailure.SubmittedDocumentExists.class,
            DocumentFailure.MissingLetter.class,
            DocumentFailure.LetterNotConfirmed.class
    })
    public ResponseEntity<ProblemDetail> error(RuntimeException error) {
        return DocumentErrorResponses.from(error);
    }
}
