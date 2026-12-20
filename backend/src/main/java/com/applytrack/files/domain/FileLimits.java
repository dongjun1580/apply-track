package com.applytrack.files.domain;

public final class FileLimits {
    public static final long MAX_BYTES = 10_485_760L;
    public static final long MAX_DOCX_DECOMPRESSED_BYTES = 40L * 1024 * 1024;
    public static final int MAX_DOCX_ENTRIES = 1000;
    public static final int MAX_ORIGINAL_NAME_LENGTH = 255;
    public static final String PDF_MEDIA_TYPE = "application/pdf";
    public static final String DOCX_MEDIA_TYPE =
            "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

    private FileLimits() {
    }
}
