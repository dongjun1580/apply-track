package com.applytrack.progress.adapter.web;

import com.applytrack.progress.application.ProgressFailure;
import com.applytrack.progress.domain.ProgressLimits;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import java.util.Set;

public final class StagePageQueryParser {
    private static final Set<String> ALLOWED = Set.of("page", "size");

    private StagePageQueryParser() {
    }

    public static PageQuery parse(HttpServletRequest request) {
        Map<String, String[]> params = request.getParameterMap();
        for (var entry : params.entrySet()) {
            if (!ALLOWED.contains(entry.getKey())) {
                throw new ProgressFailure.InvalidStage();
            }
            String[] values = entry.getValue();
            if (values == null || values.length != 1 || values[0] == null || values[0].isBlank()) {
                throw new ProgressFailure.InvalidStage();
            }
        }
        int page = params.containsKey("page") ? parsePage(params.get("page")[0]) : 0;
        int size = params.containsKey("size") ? parseSize(params.get("size")[0]) : 20;
        return new PageQuery(page, size);
    }

    private static int parsePage(String raw) {
        int value = parseAsciiInt(raw);
        if (value < 0) {
            throw new ProgressFailure.InvalidStage();
        }
        return value;
    }

    private static int parseSize(String raw) {
        int value = parseAsciiInt(raw);
        if (value < 1 || value > ProgressLimits.MAX_PAGE_SIZE) {
            throw new ProgressFailure.InvalidStage();
        }
        return value;
    }

    private static int parseAsciiInt(String raw) {
        if (!isAsciiDigits(raw)) {
            throw new ProgressFailure.InvalidStage();
        }
        try {
            return Integer.parseInt(raw);
        } catch (NumberFormatException error) {
            throw new ProgressFailure.InvalidStage();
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

    public record PageQuery(int page, int size) {
    }
}
