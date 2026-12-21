package com.applytrack.extraction.application;

import com.applytrack.extraction.domain.CaptureOcrLimits;
import com.applytrack.files.application.FileInfo;
import java.util.List;

public final class CaptureExtractionViews {
    private CaptureExtractionViews() {
    }

    public static CaptureExtractionView view(StoredCaptureExtraction stored) {
        boolean succeeded = "SUCCEEDED".equals(stored.status());
        boolean failed = "FAILED".equals(stored.status());
        return new CaptureExtractionView(
                stored.id(),
                CaptureOcrLimits.KIND,
                stored.applicationId(),
                stored.captureId(),
                new FileInfo(
                        stored.fileId(),
                        stored.originalName(),
                        stored.mediaType(),
                        stored.fileSize(),
                        stored.fileCreatedAt()
                ),
                stored.status(),
                stored.engine(),
                stored.pipelineVersion(),
                failed ? stored.failureCode() : null,
                stored.retryOf(),
                succeeded ? stored.charCount() : null,
                succeeded ? stored.completeness() : null,
                succeeded ? List.copyOf(stored.warnings()) : List.of(),
                stored.sourceHidden(),
                stored.revision(),
                stored.createdAt(),
                stored.startedAt(),
                stored.finishedAt()
        );
    }
}
