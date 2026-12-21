package com.applytrack.extraction.domain;

public final class CaptureOcrLimits {
    public static final String KIND = "QUESTION_CAPTURE";
    public static final String PIPELINE_VERSION = "capture-ocr-v1";
    public static final String ENGINE = "tesseract-5.5.6-kor-eng";
    public static final String PNG_MEDIA = "image/png";
    public static final String JPEG_MEDIA = "image/jpeg";
    public static final int MAX_EDGE_PX = 6000;
    public static final long MAX_PIXELS = 12_000_000L;
    public static final long MAX_BYTES = 10_485_760L;

    private CaptureOcrLimits() {
    }

    public static boolean acceptedMedia(String mediaType) {
        return PNG_MEDIA.equals(mediaType) || JPEG_MEDIA.equals(mediaType);
    }

    public static boolean exceedsOcrBounds(int width, int height) {
        if (width <= 0 || height <= 0) {
            return true;
        }
        if (width > MAX_EDGE_PX || height > MAX_EDGE_PX) {
            return true;
        }
        return (long) width * (long) height > MAX_PIXELS;
    }
}
