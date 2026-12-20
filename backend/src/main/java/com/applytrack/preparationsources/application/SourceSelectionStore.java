package com.applytrack.preparationsources.application;

import java.util.UUID;

public interface SourceSelectionStore {
    StoredSourceSelection visible(UUID owner, UUID applicationId);

    StoredSourceSelection replace(UUID owner, UUID applicationId, ReplaceSourcesInput input);
}
