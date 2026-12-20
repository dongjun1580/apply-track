package com.applytrack.files.domain;

import java.util.Locale;

public final class OriginalFileName {
    private static final String JPEG_ALT_EXTENSION = ".jpeg";

    private OriginalFileName() {
    }

    public static String requireSafe(String originalName) {
        if (originalName == null) {
            throw new IllegalArgumentException("INVALID_FILE");
        }
        if (originalName.isEmpty() || originalName.length() > FileLimits.MAX_ORIGINAL_NAME_LENGTH) {
            throw new IllegalArgumentException("INVALID_FILE");
        }
        if (originalName.isBlank() || originalName.trim().isEmpty()) {
            throw new IllegalArgumentException("INVALID_FILE");
        }
        if (".".equals(originalName) || "..".equals(originalName)) {
            throw new IllegalArgumentException("INVALID_FILE");
        }
        for (int i = 0; i < originalName.length(); i++) {
            char ch = originalName.charAt(i);
            if (ch <= 0x1F || ch == 0x7F || ch == '\r' || ch == '\n'
                    || ch == '\u2028' || ch == '\u2029') {
                throw new IllegalArgumentException("INVALID_FILE");
            }
            if (ch == '/' || ch == '\\' || ch == ':' || ch == '*' || ch == '?'
                    || ch == '"' || ch == '<' || ch == '>' || ch == '|') {
                throw new IllegalArgumentException("INVALID_FILE");
            }
        }
        if (originalName.contains("..")) {
            throw new IllegalArgumentException("INVALID_FILE");
        }
        return originalName;
    }

    public static FileKind requireSupportedExtension(String originalName) {
        String safe = requireSafe(originalName);
        String lower = safe.toLowerCase(Locale.ROOT);
        if (hasExtension(safe, lower, FileKind.PDF.extension())) {
            return FileKind.PDF;
        }
        if (hasExtension(safe, lower, FileKind.DOCX.extension())) {
            return FileKind.DOCX;
        }
        if (hasExtension(safe, lower, FileKind.PNG.extension())) {
            return FileKind.PNG;
        }
        if (hasExtension(safe, lower, FileKind.JPEG.extension())
                || hasExtension(safe, lower, JPEG_ALT_EXTENSION)) {
            return FileKind.JPEG;
        }
        throw new IllegalArgumentException("UNSUPPORTED_FILE");
    }

    private static boolean hasExtension(String safe, String lower, String extension) {
        return lower.endsWith(extension) && safe.length() > extension.length();
    }
}
