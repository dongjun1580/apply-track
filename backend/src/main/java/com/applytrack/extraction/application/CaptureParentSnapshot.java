package com.applytrack.extraction.application;

import java.util.UUID;

public record CaptureParentSnapshot(
        UUID applicationId,
        UUID ownerId,
        String submissionStatus,
        boolean trashed
) {
}
