package com.applytrack.files;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;

public final class FileFixtures {
    private FileFixtures() {
    }

    public static byte[] pdf(String marker) {
        return ("%PDF-1.4\n%" + marker + "\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n")
                .getBytes(StandardCharsets.US_ASCII);
    }

    public static byte[] pdf() {
        return pdf("apply-track");
    }

    public static byte[] docx() throws IOException {
        return docx(2, 32);
    }

    public static byte[] docx(int extraEntries, int extraBytes) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(out)) {
            put(zip, "[Content_Types].xml", "<Types></Types>".getBytes(StandardCharsets.UTF_8));
            put(zip, "word/document.xml", "<w:document></w:document>".getBytes(StandardCharsets.UTF_8));
            byte[] extra = new byte[Math.max(extraBytes, 0)];
            for (int i = 0; i < extraEntries; i++) {
                put(zip, "word/extra-" + i + ".xml", extra);
            }
        }
        return out.toByteArray();
    }

    public static byte[] zipBombDocx(int decompressedBytes) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(out)) {
            put(zip, "[Content_Types].xml", "<Types></Types>".getBytes(StandardCharsets.UTF_8));
            put(zip, "word/document.xml", "<w:document></w:document>".getBytes(StandardCharsets.UTF_8));
            zip.putNextEntry(new ZipEntry("word/bomb.bin"));
            byte[] zeros = new byte[8192];
            int remaining = decompressedBytes;
            while (remaining > 0) {
                int chunk = Math.min(zeros.length, remaining);
                zip.write(zeros, 0, chunk);
                remaining -= chunk;
            }
            zip.closeEntry();
        }
        return out.toByteArray();
    }

    public static byte[] incompleteDocx() throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zip = new ZipOutputStream(out)) {
            put(zip, "[Content_Types].xml", "<Types></Types>".getBytes(StandardCharsets.UTF_8));
        }
        return out.toByteArray();
    }

    private static void put(ZipOutputStream zip, String name, byte[] content) throws IOException {
        zip.putNextEntry(new ZipEntry(name));
        zip.write(content);
        zip.closeEntry();
    }
}
