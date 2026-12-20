package com.applytrack.preparation.adapter.web;

import java.util.UUID;

public record CaptureRequest(UUID requestId, UUID fileId, Long revision) {
}
