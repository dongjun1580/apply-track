package com.applytrack.preparationsources.application;

import java.util.List;
import java.util.UUID;

public record StoredSourceSelection(
        UUID applicationId,
        UUID ownerId,
        String submissionStatus,
        long revision,
        List<StoredSource> sources
) {
}
