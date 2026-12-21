package com.applytrack.extraction.application;

import com.applytrack.files.application.FileInfo;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record ExtractionView(
        UUID id,
        String kind,
        UUID documentId,
        UUID documentVersionId,
        int versionNo,
        FileInfo file,
        String status,
        String engine,
        String pipelineVersion,
        String failureCode,
        UUID retryOf,
        Integer charCount,
        Integer pageCount,
        String completeness,
        List<String> warnings,
        boolean reviewed,
        long revision,
        OffsetDateTime reviewedAt,
        OffsetDateTime createdAt,
        OffsetDateTime startedAt,
        OffsetDateTime finishedAt
) {
}
