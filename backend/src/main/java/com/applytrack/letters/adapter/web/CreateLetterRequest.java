package com.applytrack.letters.adapter.web;

import java.util.UUID;

public record CreateLetterRequest(UUID requestId, Long preparationRevision) {
}
