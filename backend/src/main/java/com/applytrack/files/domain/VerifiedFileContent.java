package com.applytrack.files.domain;

public record VerifiedFileContent(FileKind kind, long size, String sha256) {
    public String mediaType() {
        return kind.mediaType();
    }
}
