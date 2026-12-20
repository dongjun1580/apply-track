package com.applytrack.documents.application;

import com.applytrack.documents.domain.DocumentFingerprints;
import com.applytrack.documents.domain.DocumentKind;
import java.util.UUID;

public record SubmitDocumentInput(UUID requestId, String kind, UUID documentVersionId, UUID fileId) {
    public SubmitDocumentInput {
        if (requestId == null || (documentVersionId == null) == (fileId == null)) {
            throw new DocumentFailure.Invalid();
        }
        try {
            kind = DocumentKind.parse(kind).name();
        } catch (IllegalArgumentException error) {
            throw new DocumentFailure.Invalid();
        }
    }

    public DocumentKind documentKind() {
        return DocumentKind.valueOf(kind);
    }

    public boolean usesExistingVersion() {
        return documentVersionId != null;
    }

    public String fingerprint(UUID applicationId) {
        return DocumentFingerprints.submitted(applicationId, documentKind(), documentVersionId, fileId);
    }
}
