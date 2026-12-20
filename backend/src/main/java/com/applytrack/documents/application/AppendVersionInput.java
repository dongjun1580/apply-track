package com.applytrack.documents.application;

import java.util.UUID;

public record AppendVersionInput(UUID requestId, UUID fileId, Long revision) {
    public AppendVersionInput {
        if (requestId == null || fileId == null || revision == null || revision < 0) {
            throw new DocumentFailure.Invalid();
        }
    }
}
