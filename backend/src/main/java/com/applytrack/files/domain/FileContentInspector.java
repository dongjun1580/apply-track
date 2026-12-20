package com.applytrack.files.domain;

import java.io.IOException;
import java.io.InputStream;
import java.security.DigestInputStream;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

public final class FileContentInspector {
    private static final byte[] PDF_HEADER = {'%', 'P', 'D', 'F', '-'};
    private static final byte[] ZIP_HEADER = {'P', 'K', 0x03, 0x04};
    private static final byte[] ZIP_EMPTY = {'P', 'K', 0x05, 0x06};
    private static final String CONTENT_TYPES = "[Content_Types].xml";
    private static final String DOCUMENT_XML = "word/document.xml";

    private FileContentInspector() {
    }

    public static InspectedBytes readAndHash(InputStream content) throws IOException {
        if (content == null) {
            throw new IllegalArgumentException("INVALID_FILE");
        }
        MessageDigest digest = sha256();
        byte[] buffer = new byte[8192];
        byte[] prefix = new byte[8];
        int prefixLength = 0;
        long size = 0;
        try (DigestInputStream digestStream = new DigestInputStream(content, digest)) {
            int read;
            while ((read = digestStream.read(buffer)) != -1) {
                if (size + read > FileLimits.MAX_BYTES) {
                    throw new IllegalArgumentException("FILE_TOO_LARGE");
                }
                if (prefixLength < prefix.length) {
                    int copy = Math.min(read, prefix.length - prefixLength);
                    System.arraycopy(buffer, 0, prefix, prefixLength, copy);
                    prefixLength += copy;
                }
                size += read;
            }
        }
        if (size == 0) {
            throw new IllegalArgumentException("INVALID_FILE");
        }
        return new InspectedBytes(size, HexFormat.of().formatHex(digest.digest()), prefix, prefixLength);
    }

    public static FileKind verifyType(FileKind expected, InputStream content, InspectedBytes hashed) throws IOException {
        if (expected == FileKind.PDF) {
            if (!startsWith(hashed.prefix(), hashed.prefixLength(), PDF_HEADER)) {
                throw new IllegalArgumentException("UNSUPPORTED_FILE");
            }
            return FileKind.PDF;
        }
        if (expected == FileKind.DOCX) {
            if (!startsWith(hashed.prefix(), hashed.prefixLength(), ZIP_HEADER)
                    && !startsWith(hashed.prefix(), hashed.prefixLength(), ZIP_EMPTY)) {
                throw new IllegalArgumentException("UNSUPPORTED_FILE");
            }
            inspectDocx(content);
            return FileKind.DOCX;
        }
        if (expected == FileKind.PNG || expected == FileKind.JPEG) {
            ImageContentInspector.verify(expected, content, hashed);
            return expected;
        }
        throw new IllegalArgumentException("UNSUPPORTED_FILE");
    }

    public static void inspectDocx(InputStream content) throws IOException {
        boolean contentTypes = false;
        boolean document = false;
        int entries = 0;
        long decompressed = 0;
        byte[] buffer = new byte[8192];
        try (ZipInputStream zip = new ZipInputStream(content)) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                entries++;
                if (entries > FileLimits.MAX_DOCX_ENTRIES) {
                    throw new IllegalArgumentException("UNSUPPORTED_FILE");
                }
                String name = entry.getName();
                rejectUnsafeZipName(name);
                if (entry.getMethod() != ZipEntry.STORED && entry.getMethod() != ZipEntry.DEFLATED
                        && entry.getMethod() != -1) {
                    throw new IllegalArgumentException("UNSUPPORTED_FILE");
                }
                int read;
                while ((read = zip.read(buffer)) != -1) {
                    decompressed += read;
                    if (decompressed > FileLimits.MAX_DOCX_DECOMPRESSED_BYTES) {
                        throw new IllegalArgumentException("UNSUPPORTED_FILE");
                    }
                }
                if (CONTENT_TYPES.equals(name)) {
                    contentTypes = true;
                } else if (DOCUMENT_XML.equals(name)) {
                    document = true;
                }
                zip.closeEntry();
            }
        } catch (IllegalArgumentException error) {
            throw error;
        } catch (IOException error) {
            throw new IllegalArgumentException("UNSUPPORTED_FILE");
        }
        if (!contentTypes || !document) {
            throw new IllegalArgumentException("UNSUPPORTED_FILE");
        }
    }

    private static void rejectUnsafeZipName(String name) {
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("UNSUPPORTED_FILE");
        }
        String normalized = name.replace('\\', '/');
        if (normalized.startsWith("/") || normalized.contains(":/")
                || normalized.contains("../") || normalized.contains("/..")
                || normalized.equals("..") || normalized.startsWith("../")) {
            throw new IllegalArgumentException("UNSUPPORTED_FILE");
        }
        for (int i = 0; i < name.length(); i++) {
            char ch = name.charAt(i);
            if (ch <= 0x1F || ch == 0x7F) {
                throw new IllegalArgumentException("UNSUPPORTED_FILE");
            }
        }
        if (name.toLowerCase(Locale.ROOT).contains("://")) {
            throw new IllegalArgumentException("UNSUPPORTED_FILE");
        }
    }

    private static boolean startsWith(byte[] prefix, int length, byte[] expected) {
        if (length < expected.length) {
            return false;
        }
        for (int i = 0; i < expected.length; i++) {
            if (prefix[i] != expected[i]) {
                return false;
            }
        }
        return true;
    }

    private static MessageDigest sha256() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException error) {
            throw new IllegalStateException("SHA-256 unavailable");
        }
    }

    public record InspectedBytes(long size, String sha256, byte[] prefix, int prefixLength) {
    }
}
