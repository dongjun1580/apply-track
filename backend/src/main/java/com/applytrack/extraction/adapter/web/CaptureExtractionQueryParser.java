package com.applytrack.extraction.adapter.web;

import com.applytrack.extraction.application.ExtractionFailure;
import com.applytrack.extraction.domain.ExtractionLimits;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

public final class CaptureExtractionQueryParser {
    private static final Set<String> LIST_ALLOWED = Set.of("captureId", "page", "size");
    private static final Set<String> PREVIEW_ALLOWED = Set.of("page", "size");
    private static final Set<String> HISTORY_ALLOWED = Set.of("page", "size");

    private CaptureExtractionQueryParser() {
    }

    public static void requireNoQuery(HttpServletRequest request) {
        ExtractionQueryParser.requireNoQuery(request);
    }

    public static ListQuery parseList(HttpServletRequest request) {
        Map<String, String[]> params = request.getParameterMap();
        for (var entry : params.entrySet()) {
            if (!LIST_ALLOWED.contains(entry.getKey())) {
                throw new ExtractionFailure.Invalid();
            }
            String[] values = entry.getValue();
            if (values == null || values.length != 1 || values[0] == null || values[0].isBlank()) {
                throw new ExtractionFailure.Invalid();
            }
        }
        if (!params.containsKey("captureId")) {
            throw new ExtractionFailure.Invalid();
        }
        UUID captureId = parseUuid(params.get("captureId")[0]);
        int page = params.containsKey("page") ? parsePage(params.get("page")[0]) : 0;
        int size = params.containsKey("size")
                ? parseSize(params.get("size")[0], ExtractionLimits.MAX_LIST_PAGE_SIZE)
                : ExtractionLimits.DEFAULT_LIST_PAGE_SIZE;
        return new ListQuery(captureId, page, size);
    }

    public static ExtractionQueryParser.PageQuery parsePreview(HttpServletRequest request) {
        Map<String, String[]> params = request.getParameterMap();
        for (var entry : params.entrySet()) {
            if (!PREVIEW_ALLOWED.contains(entry.getKey())) {
                throw new ExtractionFailure.Invalid();
            }
            String[] values = entry.getValue();
            if (values == null || values.length != 1 || values[0] == null || values[0].isBlank()) {
                throw new ExtractionFailure.Invalid();
            }
        }
        int page = params.containsKey("page") ? parsePage(params.get("page")[0]) : 0;
        int size = params.containsKey("size")
                ? parseSize(params.get("size")[0], ExtractionLimits.MAX_PREVIEW_PAGE_SIZE)
                : ExtractionLimits.DEFAULT_PREVIEW_PAGE_SIZE;
        return new ExtractionQueryParser.PageQuery(page, size);
    }

    public static ExtractionQueryParser.PageQuery parseHistory(HttpServletRequest request) {
        Map<String, String[]> params = request.getParameterMap();
        for (var entry : params.entrySet()) {
            if (!HISTORY_ALLOWED.contains(entry.getKey())) {
                throw new ExtractionFailure.Invalid();
            }
            String[] values = entry.getValue();
            if (values == null || values.length != 1 || values[0] == null || values[0].isBlank()) {
                throw new ExtractionFailure.Invalid();
            }
        }
        int page = params.containsKey("page") ? parsePage(params.get("page")[0]) : 0;
        int size = params.containsKey("size")
                ? parseSize(params.get("size")[0], ExtractionLimits.MAX_LIST_PAGE_SIZE)
                : ExtractionLimits.DEFAULT_LIST_PAGE_SIZE;
        return new ExtractionQueryParser.PageQuery(page, size);
    }

    private static UUID parseUuid(String raw) {
        if (!raw.matches("[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}")) {
            throw new ExtractionFailure.Invalid();
        }
        try {
            return UUID.fromString(raw);
        } catch (IllegalArgumentException error) {
            throw new ExtractionFailure.Invalid();
        }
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

    public record ListQuery(UUID captureId, int page, int size) {
    }
}
