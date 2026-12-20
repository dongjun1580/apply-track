package com.applytrack.documents.adapter.web;

import java.util.UUID;

public record AppendVersionRequest(UUID requestId, UUID fileId, Long revision) {
}
