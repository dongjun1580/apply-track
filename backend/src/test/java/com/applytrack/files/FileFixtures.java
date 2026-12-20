package com.applytrack.files;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.zip.CRC32;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import javax.imageio.ImageIO;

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

    public static byte[] png() throws IOException {
        return raster("png");
    }

    public static byte[] jpeg() throws IOException {
        return raster("jpeg");
    }

    public static byte[] pngSignatureOnly() {
        return new byte[] {(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A};
    }

    public static byte[] jpegSignatureOnly() {
        return new byte[] {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF};
    }

    public static byte[] malformedPng() {
        return new byte[] {
                (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A,
                0x00, 0x01, 0x02, 0x03, 0x04, 0x05
        };
    }

    public static byte[] truncatedPng() throws IOException {
        return dropTrailer(png(), 16);
    }

    public static byte[] truncatedJpeg() throws IOException {
        return dropTrailer(jpeg(), 16);
    }

    private static byte[] dropTrailer(byte[] content, int trailerBytes) {
        int keep = Math.max(8, content.length - trailerBytes);
        if (keep >= content.length) {
            keep = Math.max(1, content.length / 2);
        }
        byte[] truncated = new byte[keep];
        System.arraycopy(content, 0, truncated, 0, keep);
        return truncated;
    }

    public static byte[] pngWithClaimedSize(int width, int height) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        out.write(pngSignatureOnly());
        byte[] ihdr = new byte[13];
        writeInt(ihdr, 0, width);
        writeInt(ihdr, 4, height);
        ihdr[8] = 8;
        ihdr[9] = 2;
        writeChunk(out, "IHDR", ihdr);
        writeChunk(out, "IEND", new byte[0]);
        return out.toByteArray();
    }

    public static byte[] jpegWithClaimedSize(int width, int height) {
        return new byte[] {
                (byte) 0xFF, (byte) 0xD8,
                (byte) 0xFF, (byte) 0xC0, 0x00, 0x11, 0x08,
                (byte) ((height >> 8) & 0xFF), (byte) (height & 0xFF),
                (byte) ((width >> 8) & 0xFF), (byte) (width & 0xFF),
                0x03, 0x01, 0x22, 0x00, 0x02, 0x11, 0x01, 0x03, 0x11, 0x01,
                (byte) 0xFF, (byte) 0xD9
        };
    }

    private static byte[] raster(String format) throws IOException {
        BufferedImage image = new BufferedImage(3, 2, BufferedImage.TYPE_INT_RGB);
        try {
            image.setRGB(0, 0, 0x336699);
            image.setRGB(2, 1, 0xCC8844);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            if (!ImageIO.write(image, format, out)) {
                throw new IOException("ImageIO writer unavailable: " + format);
            }
            return out.toByteArray();
        } finally {
            image.flush();
        }
    }

    private static void writeChunk(ByteArrayOutputStream out, String type, byte[] data) throws IOException {
        writeInt(out, data.length);
        byte[] typeBytes = type.getBytes(StandardCharsets.US_ASCII);
        out.write(typeBytes);
        out.write(data);
        CRC32 crc = new CRC32();
        crc.update(typeBytes);
        crc.update(data);
        writeInt(out, (int) crc.getValue());
    }

    private static void writeInt(ByteArrayOutputStream out, int value) {
        out.write((value >>> 24) & 0xFF);
        out.write((value >>> 16) & 0xFF);
        out.write((value >>> 8) & 0xFF);
        out.write(value & 0xFF);
    }

    private static void writeInt(byte[] target, int offset, int value) {
        target[offset] = (byte) ((value >>> 24) & 0xFF);
        target[offset + 1] = (byte) ((value >>> 16) & 0xFF);
        target[offset + 2] = (byte) ((value >>> 8) & 0xFF);
        target[offset + 3] = (byte) (value & 0xFF);
    }

    private static void put(ZipOutputStream zip, String name, byte[] content) throws IOException {
        zip.putNextEntry(new ZipEntry(name));
        zip.write(content);
        zip.closeEntry();
    }
}
