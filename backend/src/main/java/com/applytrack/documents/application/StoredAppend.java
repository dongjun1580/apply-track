package com.applytrack.documents.application;

import java.util.UUID;

public record StoredAppend(UUID documentId, long revision, StoredVersion version) {
}
