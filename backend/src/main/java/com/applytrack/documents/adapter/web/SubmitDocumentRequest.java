package com.applytrack.documents.adapter.web;

import java.util.UUID;

public record SubmitDocumentRequest(
        UUID requestId,
        String kind,
        UUID documentVersionId,
        UUID fileId,
        UUID letterVersionId
) {
}
