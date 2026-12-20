package com.applytrack.documents.application;

import com.applytrack.documents.domain.AcceptedDocumentMedia;
import com.applytrack.documents.domain.DocumentTitle;
import com.applytrack.files.application.FileInfo;
import com.applytrack.files.application.ReadyFileQuery;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

public final class DocumentService implements DocumentOperations {
    private final DocumentStore store;
    private final ReadyFileQuery files;

    public DocumentService(DocumentStore store, ReadyFileQuery files) {
        this.store = Objects.requireNonNull(store, "Document store is required");
        this.files = Objects.requireNonNull(files, "Ready file query is required");
    }

    public DocumentView create(UUID owner, CreateDocumentInput input) {
        if (input == null) {
            throw new DocumentFailure.Invalid();
        }
        requireAcceptedReady(owner, input.fileId());
        return view(store.createLibraryDocument(owner, input));
    }

    public DocumentView get(UUID owner, UUID documentId) {
        return view(store.visibleDocument(owner, documentId));
    }

    public DocumentPage<DocumentView> list(UUID owner, int page, int size) {
        requirePage(page, size);
        var stored = store.listVisible(owner, page, size);
        return new DocumentPage<>(
                stored.items().stream().map(this::view).toList(),
                stored.page(),
                stored.size(),
                stored.totalElements(),
                stored.totalPages()
        );
    }

    public AppendVersionResult append(UUID owner, UUID documentId, AppendVersionInput input) {
        if (input == null) {
            throw new DocumentFailure.Invalid();
        }
        store.visibleDocument(owner, documentId);
        requireAcceptedReady(owner, input.fileId());
        var stored = store.appendVersion(owner, documentId, input);
        return new AppendVersionResult(stored.documentId(), stored.revision(), versionView(stored.version()));
    }

    public DocumentPage<VersionView> versions(UUID owner, UUID documentId, int page, int size) {
        requirePage(page, size);
        var stored = store.listVisibleVersions(owner, documentId, page, size);
        return new DocumentPage<>(
                stored.items().stream().map(this::versionView).toList(),
                stored.page(),
                stored.size(),
                stored.totalElements(),
                stored.totalPages()
        );
    }

    public void hide(UUID owner, UUID documentId) {
        store.hide(owner, documentId);
    }

    public SubmittedDocumentList listSubmitted(UUID owner, UUID applicationId) {
        List<SubmittedDocumentView> items = store.listSubmitted(owner, applicationId).stream()
                .map(this::submittedView)
                .toList();
        return new SubmittedDocumentList(items);
    }

    public SubmittedDocumentView submit(UUID owner, UUID applicationId, SubmitDocumentInput input) {
        if (input == null || applicationId == null) {
            throw new DocumentFailure.Invalid();
        }
        store.listSubmitted(owner, applicationId);
        if (input.usesLetterVersion()) {
            return submittedView(store.submitLetterVersion(owner, applicationId, input));
        }
        if (input.usesExistingVersion()) {
            var version = store.ownedVersion(owner, input.documentVersionId());
            if (!version.documentKind().equals(input.kind())) {
                throw new DocumentFailure.Invalid();
            }
            requireAcceptedReady(owner, version.fileId());
            return submittedView(store.submitExistingVersion(owner, applicationId, input));
        }
        var file = requireAcceptedReady(owner, input.fileId());
        String hiddenTitle;
        try {
            hiddenTitle = DocumentTitle.fromOriginalName(file.originalName());
        } catch (IllegalArgumentException error) {
            throw new DocumentFailure.Invalid();
        }
        return submittedView(store.submitDirectFile(owner, applicationId, input, hiddenTitle));
    }

    private FileInfo requireAcceptedReady(UUID owner, UUID fileId) {
        var file = files.requireReady(owner, fileId);
        try {
            AcceptedDocumentMedia.requireAccepted(file.mediaType());
        } catch (IllegalArgumentException error) {
            throw new DocumentFailure.Invalid();
        }
        return file;
    }

    private DocumentView view(StoredDocument document) {
        return new DocumentView(
                document.id(),
                document.kind(),
                document.title(),
                document.inLibrary(),
                document.revision(),
                versionView(document.latestVersion()),
                document.createdAt(),
                document.updatedAt()
        );
    }

    private VersionView versionView(StoredVersion version) {
        return new VersionView(
                version.id(),
                version.documentId(),
                version.versionNo(),
                files.requireReady(version.ownerId(), version.fileId()),
                version.createdAt()
        );
    }

    private SubmittedDocumentView submittedView(StoredSubmitted submitted) {
        if (submitted.letterVersionId() != null) {
            return new SubmittedDocumentView(
                    submitted.id(),
                    submitted.applicationId(),
                    submitted.kind(),
                    null,
                    null,
                    null,
                    null,
                    null,
                    submitted.createdAt(),
                    submitted.letterVersionId()
            );
        }
        return new SubmittedDocumentView(
                submitted.id(),
                submitted.applicationId(),
                submitted.kind(),
                submitted.documentId(),
                submitted.documentVersionId(),
                submitted.versionNo(),
                submitted.documentTitle(),
                files.requireReady(submitted.ownerId(), submitted.fileId()),
                submitted.createdAt(),
                null
        );
    }

    private static void requirePage(int page, int size) {
        if (page < 0 || size < 1 || size > 100) {
            throw new DocumentFailure.Invalid();
        }
    }
}
