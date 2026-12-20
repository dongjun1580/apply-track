package com.applytrack.preparationsources.application;

import com.applytrack.files.application.ReadyFileQuery;
import com.applytrack.preparationsources.domain.AcceptedSourceMedia;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

public final class SourceSelectionService implements SourceSelectionOperations, SelectedSourceQuery {
    private final SourceSelectionStore store;
    private final ReadyFileQuery files;

    public SourceSelectionService(SourceSelectionStore store, ReadyFileQuery files) {
        this.store = Objects.requireNonNull(store, "Source selection store is required");
        this.files = Objects.requireNonNull(files, "Ready file query is required");
    }

    public SourceSelectionView get(UUID owner, UUID applicationId) {
        if (applicationId == null) {
            throw new SourceSelectionFailure.Invalid();
        }
        return view(store.visible(owner, applicationId));
    }

    public SourceSelectionView replace(UUID owner, UUID applicationId, ReplaceSourcesInput input) {
        if (applicationId == null || input == null) {
            throw new SourceSelectionFailure.Invalid();
        }
        return view(store.replace(owner, applicationId, input));
    }

    public List<SourceView> selected(UUID ownerId, UUID applicationId) {
        if (applicationId == null) {
            throw new SourceSelectionFailure.Invalid();
        }
        return views(store.visible(ownerId, applicationId).sources());
    }

    private SourceSelectionView view(StoredSourceSelection stored) {
        return new SourceSelectionView(
                stored.applicationId(),
                stored.submissionStatus(),
                stored.revision(),
                views(stored.sources())
        );
    }

    private List<SourceView> views(List<StoredSource> sources) {
        return sources.stream().map(this::view).toList();
    }

    private SourceView view(StoredSource source) {
        var file = files.requireReady(source.ownerId(), source.fileId());
        try {
            AcceptedSourceMedia.requireAccepted(file.mediaType());
        } catch (IllegalArgumentException error) {
            throw new SourceSelectionFailure.Invalid();
        }
        return new SourceView(
                source.kind(),
                source.documentId(),
                source.documentVersionId(),
                source.versionNo(),
                source.documentTitle(),
                source.inLibrary(),
                file
        );
    }
}
