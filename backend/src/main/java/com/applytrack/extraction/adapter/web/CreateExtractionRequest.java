package com.applytrack.extraction.adapter.web;

import java.util.UUID;

public record CreateExtractionRequest(UUID requestId, UUID retryOf) {
}
