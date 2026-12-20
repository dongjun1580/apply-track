package com.applytrack.documents.adapter.web;

import java.util.UUID;

public record CreateDocumentRequest(UUID requestId, String kind, String title, UUID fileId) {
}
