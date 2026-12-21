package com.applytrack.extraction.domain;

import java.util.ArrayList;
import java.util.List;

public final class PreviewChunks {
    private PreviewChunks() {
    }

    public static List<String> split(String text) {
        if (text == null || text.isEmpty()) {
            return List.of();
        }
        List<String> chunks = new ArrayList<>();
        int index = 0;
        int length = text.length();
        while (index < length) {
            int end = Math.min(index + ExtractionLimits.PREVIEW_CHUNK_UTF16, length);
            if (end < length && Character.isHighSurrogate(text.charAt(end - 1))) {
                end--;
            }
            if (end <= index) {
                end = Math.min(index + 2, length);
            }
            chunks.add(text.substring(index, end));
            index = end;
        }
        return List.copyOf(chunks);
    }
}
