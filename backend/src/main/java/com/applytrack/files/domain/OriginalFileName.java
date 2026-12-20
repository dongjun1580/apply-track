package com.applytrack.files.domain;

import java.util.Locale;

public final class OriginalFileName {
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
        if (lower.endsWith(FileKind.PDF.extension()) && safe.length() > FileKind.PDF.extension().length()) {
            return FileKind.PDF;
        }
        if (lower.endsWith(FileKind.DOCX.extension()) && safe.length() > FileKind.DOCX.extension().length()) {
            return FileKind.DOCX;
        }
        throw new IllegalArgumentException("UNSUPPORTED_FILE");
    }
}
