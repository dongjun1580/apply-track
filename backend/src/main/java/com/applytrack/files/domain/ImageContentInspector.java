package com.applytrack.files.domain;

import java.awt.image.BufferedImage;
import java.io.IOException;
import java.io.InputStream;
import java.util.Iterator;
import java.util.Locale;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.MemoryCacheImageInputStream;

final class ImageContentInspector {
    private static final byte[] PNG_SIGNATURE = {
            (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A
    };
    private static final byte[] JPEG_SIGNATURE = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF};

    private ImageContentInspector() {
    }

    static void verify(FileKind expected, InputStream content, FileContentInspector.InspectedBytes hashed) {
        if (content == null || hashed == null) {
            throw unsupported();
        }
        requireMagic(expected, hashed);
        ImageReader reader = null;
        BufferedImage decoded = null;
        try (MemoryCacheImageInputStream input = new MemoryCacheImageInputStream(content)) {
            requireCompleteTrailer(expected, input, hashed.size());
            input.seek(0);
            Iterator<ImageReader> readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) {
                throw unsupported();
            }
            reader = readers.next();
            disposeRemaining(readers);
            String format = reader.getFormatName();
            requireAllowedFormat(expected, format);
            input.seek(0);
            reader.setInput(input, true, true);
            int width = reader.getWidth(0);
            int height = reader.getHeight(0);
            requireBoundedDimensions(width, height);
            decoded = reader.read(0);
            if (decoded == null || decoded.getWidth() <= 0 || decoded.getHeight() <= 0) {
                throw unsupported();
            }
        } catch (IllegalArgumentException error) {
            throw error;
        } catch (IOException | RuntimeException error) {
            throw unsupported();
        } finally {
            if (decoded != null) {
                decoded.flush();
            }
            if (reader != null) {
                reader.dispose();
            }
        }
    }

    private static void requireCompleteTrailer(FileKind kind, MemoryCacheImageInputStream input, long size) throws IOException {
        if (kind == FileKind.PNG) {
            if (size < 20) throw unsupported();
            input.seek(size - 12);
            // The final PNG chunk must be a complete zero-length IEND with its standard CRC.
            if (input.readInt() != 0 || input.readInt() != 0x49454E44 || input.readInt() != 0xAE426082) {
                throw unsupported();
            }
        } else if (kind == FileKind.JPEG) {
            if (size < 5) throw unsupported();
            input.seek(size - 2);
            if (input.readUnsignedShort() != 0xFFD9) throw unsupported();
        } else {
            throw unsupported();
        }
    }

    private static void requireMagic(FileKind expected, FileContentInspector.InspectedBytes hashed) {
        if (expected == FileKind.PNG) {
            if (!startsWith(hashed.prefix(), hashed.prefixLength(), PNG_SIGNATURE)) {
                throw unsupported();
            }
            return;
        }
        if (expected == FileKind.JPEG) {
            if (!startsWith(hashed.prefix(), hashed.prefixLength(), JPEG_SIGNATURE)) {
                throw unsupported();
            }
            return;
        }
        throw unsupported();
    }

    private static void requireAllowedFormat(FileKind expected, String format) {
        if (format == null) {
            throw unsupported();
        }
        String normalized = format.toUpperCase(Locale.ROOT);
        if (!"PNG".equals(normalized) && !"JPEG".equals(normalized)) {
            throw unsupported();
        }
        if (expected == FileKind.PNG && !"PNG".equals(normalized)) {
            throw unsupported();
        }
        if (expected == FileKind.JPEG && !"JPEG".equals(normalized)) {
            throw unsupported();
        }
    }

    private static void requireBoundedDimensions(int width, int height) {
        if (width <= 0 || height <= 0) {
            throw unsupported();
        }
        if (width > FileLimits.MAX_IMAGE_DIMENSION || height > FileLimits.MAX_IMAGE_DIMENSION) {
            throw unsupported();
        }
        long pixels = (long) width * (long) height;
        if (pixels > FileLimits.MAX_IMAGE_PIXELS) {
            throw unsupported();
        }
    }

    private static boolean startsWith(byte[] prefix, int length, byte[] expected) {
        if (prefix == null || length < expected.length) {
            return false;
        }
        for (int i = 0; i < expected.length; i++) {
            if (prefix[i] != expected[i]) {
                return false;
            }
        }
        return true;
    }

    private static void disposeRemaining(Iterator<ImageReader> readers) {
        while (readers.hasNext()) {
            readers.next().dispose();
        }
    }

    private static IllegalArgumentException unsupported() {
        return new IllegalArgumentException("UNSUPPORTED_FILE");
    }
}
