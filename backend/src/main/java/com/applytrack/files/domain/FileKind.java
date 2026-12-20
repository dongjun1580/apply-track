package com.applytrack.files.domain;

public enum FileKind {
    PDF(FileLimits.PDF_MEDIA_TYPE, ".pdf"),
    DOCX(FileLimits.DOCX_MEDIA_TYPE, ".docx");

    private final String mediaType;
    private final String extension;

    FileKind(String mediaType, String extension) {
        this.mediaType = mediaType;
        this.extension = extension;
    }

    public String mediaType() {
        return mediaType;
    }

    public String extension() {
        return extension;
    }
}
