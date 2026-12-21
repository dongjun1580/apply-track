package com.applytrack.extraction.application;

import com.applytrack.extraction.domain.ExtractionLimits;
import com.applytrack.files.application.FileInfo;
import java.util.List;

public final class ExtractionViews {
    private ExtractionViews() {
    }

    public static ExtractionView view(StoredExtraction stored) {
        boolean succeeded = "SUCCEEDED".equals(stored.status());
        boolean failed = "FAILED".equals(stored.status());
        return new ExtractionView(
                stored.id(),
                stored.kind(),
                stored.documentId(),
                stored.documentVersionId(),
                stored.versionNo(),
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
                succeeded ? stored.pageCount() : null,
                succeeded ? stored.completeness() : null,
                succeeded ? List.copyOf(stored.warnings()) : List.of(),
                stored.reviewed(),
                stored.revision(),
                stored.reviewed() ? stored.reviewedAt() : null,
                stored.createdAt(),
                stored.startedAt(),
                stored.finishedAt()
        );
    }

    public static Integer storedPageCount(String mediaType, Integer pageCount) {
        if (ExtractionLimits.DOCX_MEDIA.equals(mediaType)) {
            return null;
        }
        return pageCount;
    }
}
