package com.applytrack.documents.application;

import com.applytrack.files.application.FileInfo;
import java.time.OffsetDateTime;
import java.util.UUID;

public record VersionView(
        UUID id,
        UUID documentId,
        int versionNo,
        FileInfo file,
        OffsetDateTime createdAt
) {
}
