package com.applytrack.documents.application;

import java.time.OffsetDateTime;
import java.util.UUID;

public record DocumentView(
        UUID id,
        String kind,
        String title,
        boolean inLibrary,
        long revision,
        VersionView latestVersion,
        OffsetDateTime createdAt,
        OffsetDateTime updatedAt
) {
}
