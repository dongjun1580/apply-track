package com.applytrack.extraction.adapter.web;

import com.applytrack.extraction.application.ExtractionFailure;
import com.applytrack.extraction.domain.ExtractionLimits;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import java.util.Set;

public final class ExtractionQueryParser {
    private static final Set<String> ALLOWED = Set.of("page", "size");

    private ExtractionQueryParser() {
    }

    public static void requireNoQuery(HttpServletRequest request) {
        if (!request.getParameterMap().isEmpty()) {
            throw new ExtractionFailure.Invalid();
        }
    }

    public static PageQuery parseList(HttpServletRequest request) {
        return parse(request, ExtractionLimits.DEFAULT_LIST_PAGE_SIZE, ExtractionLimits.MAX_LIST_PAGE_SIZE);
    }

    public static PageQuery parsePreview(HttpServletRequest request) {
        return parse(request, ExtractionLimits.DEFAULT_PREVIEW_PAGE_SIZE, ExtractionLimits.MAX_PREVIEW_PAGE_SIZE);
    }

    private static PageQuery parse(HttpServletRequest request, int defaultSize, int maxSize) {
        Map<String, String[]> params = request.getParameterMap();
        for (var entry : params.entrySet()) {
            if (!ALLOWED.contains(entry.getKey())) {
                throw new ExtractionFailure.Invalid();
            }
            String[] values = entry.getValue();
            if (values == null || values.length != 1 || values[0] == null || values[0].isBlank()) {
                throw new ExtractionFailure.Invalid();
            }
        }
        int page = params.containsKey("page") ? parsePage(params.get("page")[0]) : 0;
        int size = params.containsKey("size") ? parseSize(params.get("size")[0], maxSize) : defaultSize;
        return new PageQuery(page, size);
    }

    private static int parsePage(String raw) {
        int value = parseAsciiInt(raw);
        if (value < 0) {
            throw new ExtractionFailure.Invalid();
        }
        return value;
    }

    private static int parseSize(String raw, int maxSize) {
        int value = parseAsciiInt(raw);
        if (value < 1 || value > maxSize) {
            throw new ExtractionFailure.Invalid();
        }
        return value;
    }

    private static int parseAsciiInt(String raw) {
        if (!AsciiDigits.isAsciiDigits(raw)) {
            throw new ExtractionFailure.Invalid();
        }
        try {
            return Integer.parseInt(raw);
        } catch (NumberFormatException error) {
            throw new ExtractionFailure.Invalid();
        }
    }

    public record PageQuery(int page, int size) {
    }
}
