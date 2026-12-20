package com.applytrack.documents.application;

import java.util.UUID;

public interface DocumentOperations {
    DocumentView create(UUID owner, CreateDocumentInput input);

    DocumentView get(UUID owner, UUID documentId);

    DocumentPage<DocumentView> list(UUID owner, int page, int size);

    AppendVersionResult append(UUID owner, UUID documentId, AppendVersionInput input);

    DocumentPage<VersionView> versions(UUID owner, UUID documentId, int page, int size);

    void hide(UUID owner, UUID documentId);

    SubmittedDocumentList listSubmitted(UUID owner, UUID applicationId);

    SubmittedDocumentView submit(UUID owner, UUID applicationId, SubmitDocumentInput input);
}
