package com.applytrack.preparation.application;

import com.applytrack.files.application.FileInfo;
import java.time.OffsetDateTime;
import java.util.UUID;

public record CaptureView(UUID id, int position, FileInfo file, OffsetDateTime createdAt) {
}
