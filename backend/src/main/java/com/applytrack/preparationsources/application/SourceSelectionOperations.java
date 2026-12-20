package com.applytrack.preparationsources.application;

import java.util.UUID;

public interface SourceSelectionOperations {
    SourceSelectionView get(UUID owner, UUID applicationId);

    SourceSelectionView replace(UUID owner, UUID applicationId, ReplaceSourcesInput input);
}
