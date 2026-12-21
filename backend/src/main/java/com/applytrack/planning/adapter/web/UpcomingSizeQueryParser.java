package com.applytrack.planning.adapter.web;

import com.applytrack.planning.application.PlanningFailure;
import com.applytrack.planning.domain.PlanningLimits;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;

public final class UpcomingSizeQueryParser {
    private UpcomingSizeQueryParser() {
    }

    public static int parse(HttpServletRequest request) {
        Map<String, String[]> params = request.getParameterMap();
        if (params.isEmpty()) {
            return PlanningLimits.DEFAULT_UPCOMING_SIZE;
        }
        if (params.size() != 1 || !params.containsKey("size")) {
            throw new PlanningFailure.InvalidSchedule();
        }
        String[] values = params.get("size");
        if (values == null || values.length != 1 || values[0] == null || values[0].isBlank()) {
            throw new PlanningFailure.InvalidSchedule();
        }
        String raw = values[0];
        if (!AsciiDigits.isAsciiDigits(raw)) {
            throw new PlanningFailure.InvalidSchedule();
        }
        try {
            int size = Integer.parseInt(raw);
            if (size < 1 || size > PlanningLimits.MAX_UPCOMING_SIZE) {
                throw new PlanningFailure.InvalidSchedule();
            }
            return size;
        } catch (NumberFormatException error) {
            throw new PlanningFailure.InvalidSchedule();
        }
    }
}
