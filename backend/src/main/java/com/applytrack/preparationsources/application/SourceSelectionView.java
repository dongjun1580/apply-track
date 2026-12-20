package com.applytrack.preparationsources.application;

import java.util.List;
import java.util.UUID;

public record SourceSelectionView(
        UUID applicationId,
        String submissionStatus,
        long revision,
        List<SourceView> sources
) {
}
