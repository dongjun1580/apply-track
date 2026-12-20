package com.applytrack.documents.application;

import com.applytrack.files.application.FileInfo;
import java.time.OffsetDateTime;
import java.util.UUID;

public record SubmittedDocumentView(
        UUID id,
        UUID applicationId,
        String kind,
        UUID documentId,
        UUID documentVersionId,
        Integer versionNo,
        String documentTitle,
        FileInfo file,
        OffsetDateTime createdAt,
        UUID letterVersionId
) {
    public SubmittedDocumentView(
            UUID id,
            UUID applicationId,
            String kind,
            UUID documentId,
            UUID documentVersionId,
            int versionNo,
            String documentTitle,
            FileInfo file,
            OffsetDateTime createdAt
    ) {
        this(
                id,
                applicationId,
                kind,
                documentId,
                documentVersionId,
                versionNo,
                documentTitle,
                file,
                createdAt,
                null
        );
    }
}
