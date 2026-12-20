package com.applytrack.documents.application;

import com.applytrack.documents.domain.DocumentFingerprints;
import com.applytrack.documents.domain.DocumentKind;
import java.util.UUID;

public record SubmitDocumentInput(
        UUID requestId,
        String kind,
        UUID documentVersionId,
        UUID fileId,
        UUID letterVersionId
) {
    public SubmitDocumentInput(UUID requestId, String kind, UUID documentVersionId, UUID fileId) {
        this(requestId, kind, documentVersionId, fileId, null);
    }

    public SubmitDocumentInput {
        int sources = (documentVersionId == null ? 0 : 1)
                + (fileId == null ? 0 : 1)
                + (letterVersionId == null ? 0 : 1);
        if (requestId == null || sources != 1) {
            throw new DocumentFailure.Invalid();
        }
        try {
            kind = DocumentKind.parse(kind).name();
        } catch (IllegalArgumentException error) {
            throw new DocumentFailure.Invalid();
        }
        if (letterVersionId != null && !DocumentKind.COVER_LETTER.name().equals(kind)) {
            throw new DocumentFailure.Invalid();
        }
    }

    public DocumentKind documentKind() {
        return DocumentKind.valueOf(kind);
    }

    public boolean usesExistingVersion() {
        return documentVersionId != null;
    }

    public boolean usesLetterVersion() {
        return letterVersionId != null;
    }

    public String fingerprint(UUID applicationId) {
        return DocumentFingerprints.submitted(
                applicationId, documentKind(), documentVersionId, fileId, letterVersionId);
    }
}
