package com.applytrack.planning.adapter.web;

import com.applytrack.planning.application.PlanningFailure;
import com.applytrack.planning.domain.PlanningLimits;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;
import java.util.Set;

public final class SchedulePageQueryParser {
    private static final Set<String> ALLOWED = Set.of("page", "size");

    private SchedulePageQueryParser() {
    }

    public static PageQuery parse(HttpServletRequest request) {
        Map<String, String[]> params = request.getParameterMap();
        for (var entry : params.entrySet()) {
            if (!ALLOWED.contains(entry.getKey())) {
                throw new PlanningFailure.InvalidSchedule();
            }
            String[] values = entry.getValue();
            if (values == null || values.length != 1 || values[0] == null || values[0].isBlank()) {
                throw new PlanningFailure.InvalidSchedule();
            }
        }
        int page = params.containsKey("page") ? parsePage(params.get("page")[0]) : 0;
        int size = params.containsKey("size") ? parseSize(params.get("size")[0]) : PlanningLimits.DEFAULT_PAGE_SIZE;
        return new PageQuery(page, size);
    }

    private static int parsePage(String raw) {
        int value = parseAsciiInt(raw);
        if (value < 0) {
            throw new PlanningFailure.InvalidSchedule();
        }
        return value;
    }

    private static int parseSize(String raw) {
        int value = parseAsciiInt(raw);
        if (value < 1 || value > PlanningLimits.MAX_PAGE_SIZE) {
            throw new PlanningFailure.InvalidSchedule();
        }
        return value;
    }

    private static int parseAsciiInt(String raw) {
        if (!AsciiDigits.isAsciiDigits(raw)) {
            throw new PlanningFailure.InvalidSchedule();
        }
        try {
            return Integer.parseInt(raw);
        } catch (NumberFormatException error) {
            throw new PlanningFailure.InvalidSchedule();
        }
    }

    public record PageQuery(int page, int size) {
    }
}
