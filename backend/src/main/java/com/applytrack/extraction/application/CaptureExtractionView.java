package com.applytrack.extraction.application;

import com.applytrack.files.application.FileInfo;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;

public record CaptureExtractionView(
        UUID id,
        String kind,
        UUID applicationId,
        UUID captureId,
        FileInfo file,
        String status,
        String engine,
        String pipelineVersion,
        String failureCode,
        UUID retryOf,
        Integer charCount,
        String completeness,
        List<String> warnings,
        boolean sourceHidden,
        long revision,
        OffsetDateTime createdAt,
        OffsetDateTime startedAt,
        OffsetDateTime finishedAt
) {
}
