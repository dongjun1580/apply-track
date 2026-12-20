package com.applytrack.documents.adapter.web;

import com.applytrack.documents.application.AppendVersionInput;
import com.applytrack.documents.application.AppendVersionResult;
import com.applytrack.documents.application.CreateDocumentInput;
import com.applytrack.documents.application.DocumentFailure;
import com.applytrack.documents.application.DocumentOperations;
import com.applytrack.documents.application.DocumentPage;
import com.applytrack.documents.application.DocumentView;
import com.applytrack.documents.application.VersionView;
import com.applytrack.auth.application.port.in.CurrentUser;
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
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/documents")
public class DocumentController {
    private final DocumentOperations documents;
    private final CurrentUser user;

    public DocumentController(DocumentOperations documents, CurrentUser user) {
        this.documents = documents;
        this.user = user;
    }

    @PostMapping
    public ResponseEntity<DocumentView> create(@RequestBody CreateDocumentRequest body) {
        if (body == null) {
            throw new DocumentFailure.Invalid();
        }
        var view = documents.create(user.requireUserId(), new CreateDocumentInput(
                body.requestId(), body.kind(), body.title(), body.fileId()));
        return ResponseEntity.created(URI.create("/api/documents/" + view.id())).body(view);
    }

    @GetMapping
    public DocumentPage<DocumentView> list(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return documents.list(user.requireUserId(), page, size);
    }

    @GetMapping("/{id}")
    public DocumentView get(@PathVariable UUID id) {
        return documents.get(user.requireUserId(), id);
    }

    @PostMapping("/{id}/versions")
    public ResponseEntity<AppendVersionResult> append(@PathVariable UUID id, @RequestBody AppendVersionRequest body) {
        if (body == null) {
            throw new DocumentFailure.Invalid();
        }
        var result = documents.append(user.requireUserId(), id, new AppendVersionInput(
                body.requestId(), body.fileId(), body.revision()));
        return ResponseEntity.created(URI.create("/api/documents/" + id + "/versions")).body(result);
    }

    @GetMapping("/{id}/versions")
    public DocumentPage<VersionView> versions(
            @PathVariable UUID id,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size
    ) {
        return documents.versions(user.requireUserId(), id, page, size);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> hide(@PathVariable UUID id) {
        documents.hide(user.requireUserId(), id);
        return ResponseEntity.noContent().build();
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
            DocumentFailure.RequestConflict.class,
            DocumentFailure.RevisionConflict.class
    })
    public ResponseEntity<ProblemDetail> error(RuntimeException error) {
        return DocumentErrorResponses.from(error);
    }
}
