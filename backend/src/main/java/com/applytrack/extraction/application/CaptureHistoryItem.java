package com.applytrack.extraction.application;

import com.applytrack.files.application.FileInfo;
import java.time.OffsetDateTime;
import java.util.UUID;

public record CaptureHistoryItem(
        UUID captureId,
        int position,
        FileInfo file,
        boolean sourceHidden,
        OffsetDateTime createdAt
) {
}
