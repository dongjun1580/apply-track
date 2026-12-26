package com.applytrack.lettergeneration.adapter.web;

import com.applytrack.lettergeneration.application.LetterGenerationFailure;
import com.applytrack.lettergeneration.domain.LetterGenerationLimits;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import java.util.Set;

public final class LetterGenerationQueryParser {
    private static final Set<String> ALLOWED = Set.of("page", "size");

    private LetterGenerationQueryParser() {
    }

    public static void requireNoQuery(HttpServletRequest request) {
        if (request.getQueryString() != null && !request.getQueryString().isEmpty()) {
            throw new LetterGenerationFailure.Invalid();
        }
    }

    public static PageQuery parseList(HttpServletRequest request) {
        Map<String, String[]> params = request.getParameterMap();
        for (var entry : params.entrySet()) {
            if (!ALLOWED.contains(entry.getKey())) {
                throw new LetterGenerationFailure.Invalid();
            }
            String[] values = entry.getValue();
            if (values == null || values.length != 1 || values[0] == null || values[0].isBlank()) {
                throw new LetterGenerationFailure.Invalid();
            }
        }
        int page = params.containsKey("page") ? parsePage(params.get("page")[0]) : 0;
        int size = params.containsKey("size")
                ? parseSize(params.get("size")[0])
                : LetterGenerationLimits.DEFAULT_PAGE_SIZE;
        return new PageQuery(page, size);
    }

    private static int parsePage(String raw) {
        int value = parseAsciiInt(raw);
        if (value < 0) {
            throw new LetterGenerationFailure.Invalid();
        }
        return value;
    }

    private static int parseSize(String raw) {
        int value = parseAsciiInt(raw);
        if (value < 1 || value > LetterGenerationLimits.MAX_PAGE_SIZE) {
            throw new LetterGenerationFailure.Invalid();
        }
        return value;
    }

    private static int parseAsciiInt(String raw) {
        if (!asciiDigits(raw)) {
            throw new LetterGenerationFailure.Invalid();
        }
        try {
            return Integer.parseInt(raw);
        } catch (NumberFormatException error) {
            throw new LetterGenerationFailure.Invalid();
        }
    }

    private static boolean asciiDigits(String raw) {
        if (raw == null || raw.isEmpty()) {
            return false;
        }
        for (int i = 0; i < raw.length(); i++) {
            char ch = raw.charAt(i);
            if (ch < '0' || ch > '9') {
                return false;
            }
        }
        return true;
    }

    public record PageQuery(int page, int size) {
    }
}
