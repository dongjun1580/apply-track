package com.applytrack.applications.adapter.web;

import com.applytrack.applications.application.ApplicationTrashQuery;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import java.util.Set;

public final class ApplicationTrashQueryParser {
    private static final Set<String> ALLOWED = Set.of("page", "size");

    private ApplicationTrashQueryParser() {
    }

    public static ApplicationTrashQuery parse(HttpServletRequest request) {
        Map<String, String[]> params = request.getParameterMap();
        for (var entry : params.entrySet()) {
            if (!ALLOWED.contains(entry.getKey())) {
                throw invalid();
            }
            String[] values = entry.getValue();
            if (values == null || values.length != 1 || values[0] == null || values[0].isBlank()) {
                throw invalid();
            }
        }
        int page = params.containsKey("page") ? parsePage(single(params, "page")) : 0;
        int size = params.containsKey("size") ? parseSize(single(params, "size")) : 20;
        return new ApplicationTrashQuery(page, size);
    }

    private static String single(Map<String, String[]> params, String key) {
        return params.get(key)[0];
    }

    private static int parsePage(String raw) {
        int value = parseAsciiInt(raw);
        if (value < 0) {
            throw invalid();
        }
        return value;
    }

    private static int parseSize(String raw) {
        int value = parseAsciiInt(raw);
        if (value < 1 || value > 100) {
            throw invalid();
        }
        return value;
    }

    private static int parseAsciiInt(String raw) {
        if (!isAsciiDigits(raw)) {
            throw invalid();
        }
        try {
            return Integer.parseInt(raw);
        } catch (NumberFormatException error) {
            throw invalid();
        }
    }

    static boolean isAsciiDigits(String raw) {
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

    private static IllegalArgumentException invalid() {
        return new IllegalArgumentException("Invalid trash query");
    }
}
