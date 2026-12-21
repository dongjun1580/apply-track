package com.applytrack.extraction.adapter.parser;

import com.applytrack.extraction.application.parser.ParserFailure;
import com.applytrack.files.domain.FileLimits;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.util.Locale;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

final class DocxZipBounds {
    private static final String CONTENT_TYPES = "[Content_Types].xml";
    private static final String DOCUMENT_XML = "word/document.xml";

    private DocxZipBounds() {
    }

    static void reinspect(byte[] content, ParserTimeBudget budget) {
        budget.check();
        inspectLocally(content, budget);
        budget.check();
    }

    private static void inspectLocally(byte[] content, ParserTimeBudget budget) {
        boolean contentTypes = false;
        boolean document = false;
        int entries = 0;
        long decompressed = 0;
        byte[] buffer = new byte[8192];
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(content))) {
            ZipEntry entry;
            while ((entry = zip.getNextEntry()) != null) {
                budget.check();
                entries++;
                if (entries > FileLimits.MAX_DOCX_ENTRIES) {
                    throw new ParserFailure("LIMIT_EXCEEDED");
                }
                String name = entry.getName();
                rejectUnsafeZipName(name);
                if (entry.getMethod() != ZipEntry.STORED && entry.getMethod() != ZipEntry.DEFLATED
                        && entry.getMethod() != -1) {
                    throw new ParserFailure("PARSE_FAILED");
                }
                int read;
                while ((read = zip.read(buffer)) != -1) {
                    budget.check();
                    decompressed += read;
                    if (decompressed > FileLimits.MAX_DOCX_DECOMPRESSED_BYTES) {
                        throw new ParserFailure("LIMIT_EXCEEDED");
                    }
                }
                if (CONTENT_TYPES.equals(name)) {
                    contentTypes = true;
                } else if (DOCUMENT_XML.equals(name)) {
                    document = true;
                }
                zip.closeEntry();
            }
        } catch (ParserFailure failure) {
            throw failure;
        } catch (IOException error) {
            throw new ParserFailure("PARSE_FAILED");
        }
        if (!contentTypes || !document) {
            throw new ParserFailure("PARSE_FAILED");
        }
    }

    private static void rejectUnsafeZipName(String name) {
        if (name == null || name.isBlank()) {
            throw new ParserFailure("PARSE_FAILED");
        }
        String normalized = name.replace('\\', '/');
        if (normalized.startsWith("/") || normalized.contains(":/")
                || normalized.contains("../") || normalized.contains("/..")
                || normalized.equals("..") || normalized.startsWith("../")) {
            throw new ParserFailure("PARSE_FAILED");
        }
        for (int i = 0; i < name.length(); i++) {
            char ch = name.charAt(i);
            if (ch <= 0x1F || ch == 0x7F) {
                throw new ParserFailure("PARSE_FAILED");
            }
        }
        if (name.toLowerCase(Locale.ROOT).contains("://")) {
            throw new ParserFailure("PARSE_FAILED");
        }
    }
}
