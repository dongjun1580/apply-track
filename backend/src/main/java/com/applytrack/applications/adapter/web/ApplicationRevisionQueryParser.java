package com.applytrack.applications.adapter.web;

import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;

public final class ApplicationRevisionQueryParser {
    private ApplicationRevisionQueryParser() {
    }

    public static long parse(HttpServletRequest request) {
        Map<String, String[]> params = request.getParameterMap();
        if (params.size() != 1 || !params.containsKey("revision")) {
            throw invalid();
        }
        String[] values = params.get("revision");
        if (values == null || values.length != 1 || values[0] == null || values[0].isBlank()) {
            throw invalid();
        }
        String raw = values[0];
        if (!ApplicationTrashQueryParser.isAsciiDigits(raw)) {
            throw invalid();
        }
        try {
            return Long.parseLong(raw);
        } catch (NumberFormatException error) {
            throw invalid();
        }
    }

    private static IllegalArgumentException invalid() {
        return new IllegalArgumentException("Invalid revision query");
    }
}
