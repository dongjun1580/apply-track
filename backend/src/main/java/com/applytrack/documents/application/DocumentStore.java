package com.applytrack.documents.application;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface DocumentStore {
    StoredDocument createLibraryDocument(UUID owner, CreateDocumentInput input);

    Optional<StoredDocument> findOwnedByCreationRequest(UUID owner, UUID requestId);

    StoredDocument visibleDocument(UUID owner, UUID documentId);

    DocumentPage<StoredDocument> listVisible(UUID owner, int page, int size);

    StoredAppend appendVersion(UUID owner, UUID documentId, AppendVersionInput input);

    DocumentPage<StoredVersion> listVisibleVersions(UUID owner, UUID documentId, int page, int size);

    void hide(UUID owner, UUID documentId);

    StoredVersion ownedVersion(UUID owner, UUID versionId);

    List<StoredSubmitted> listSubmitted(UUID owner, UUID applicationId);

    StoredSubmitted submitExistingVersion(UUID owner, UUID applicationId, SubmitDocumentInput input);

    StoredSubmitted submitDirectFile(UUID owner, UUID applicationId, SubmitDocumentInput input, String hiddenTitle);

    StoredSubmitted submitLetterVersion(UUID owner, UUID applicationId, SubmitDocumentInput input);

    Optional<StoredSubmitted> findSubmittedByRequest(UUID owner, UUID requestId);
}
