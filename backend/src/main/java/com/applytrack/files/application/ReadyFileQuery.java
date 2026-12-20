package com.applytrack.files.application;

import java.util.UUID;

/** Resolves only the caller's fully stored, immutable files. */
public interface ReadyFileQuery {
    FileInfo requireReady(UUID ownerId, UUID fileId);
}
