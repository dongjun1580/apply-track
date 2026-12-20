package com.applytrack.preparation.application;

import java.util.UUID;

public record CaptureCreated(UUID captureId, PreparationView preparation) {
}
