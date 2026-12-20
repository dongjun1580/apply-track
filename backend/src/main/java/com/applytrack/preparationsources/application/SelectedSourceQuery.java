package com.applytrack.preparationsources.application;

import java.util.List;
import java.util.UUID;

public interface SelectedSourceQuery {
    List<SourceView> selected(UUID ownerId, UUID applicationId);
}
