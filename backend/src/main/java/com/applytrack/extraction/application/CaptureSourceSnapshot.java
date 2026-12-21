package com.applytrack.extraction.application;

import java.time.Instant;
import java.util.UUID;

public record CaptureSourceSnapshot(
        UUID applicationId,
        UUID captureId,
        UUID ownerId,
        UUID fileId,
        String originalName,
        String mediaType,
        long fileSize,
        Instant fileCreatedAt,
        boolean captureHidden,
        String submissionStatus,
        boolean applicationTrashed,
        boolean fileReady
) {
}
