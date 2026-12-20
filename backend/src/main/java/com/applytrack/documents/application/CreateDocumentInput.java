package com.applytrack.documents.application;

import com.applytrack.documents.domain.DocumentFingerprints;
import com.applytrack.documents.domain.DocumentKind;
import com.applytrack.documents.domain.DocumentTitle;
import java.util.UUID;

public record CreateDocumentInput(UUID requestId, String kind, String title, UUID fileId) {
    public CreateDocumentInput {
        if (requestId == null || fileId == null) {
            throw new DocumentFailure.Invalid();
        }
        try {
            kind = DocumentKind.parse(kind).name();
            title = DocumentTitle.normalize(title);
        } catch (IllegalArgumentException error) {
            throw new DocumentFailure.Invalid();
        }
    }

    public DocumentKind documentKind() {
        return DocumentKind.valueOf(kind);
    }

    public String fingerprint() {
        return DocumentFingerprints.creation(documentKind(), title, fileId);
    }
}
