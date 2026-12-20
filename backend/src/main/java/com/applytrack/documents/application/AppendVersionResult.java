package com.applytrack.documents.application;

import java.util.UUID;

public record AppendVersionResult(UUID documentId, long revision, VersionView version) {
}
