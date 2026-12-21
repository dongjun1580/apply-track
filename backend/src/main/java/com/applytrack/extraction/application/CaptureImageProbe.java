package com.applytrack.extraction.application;

import java.util.Optional;
import java.util.UUID;

public interface CaptureImageProbe {
    Optional<ImageSize> probe(UUID owner, UUID fileId);

    record ImageSize(int width, int height) {
    }
}
