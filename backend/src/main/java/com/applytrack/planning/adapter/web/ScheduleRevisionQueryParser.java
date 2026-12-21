package com.applytrack.planning.adapter.web;

import com.applytrack.planning.application.PlanningFailure;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;

public final class ScheduleRevisionQueryParser {
    private ScheduleRevisionQueryParser() {
    }

    public static long parse(HttpServletRequest request) {
        Map<String, String[]> params = request.getParameterMap();
        if (params.size() != 1 || !params.containsKey("revision")) {
            throw new PlanningFailure.InvalidSchedule();
        }
        String[] values = params.get("revision");
        if (values == null || values.length != 1 || values[0] == null || values[0].isBlank()) {
            throw new PlanningFailure.InvalidSchedule();
        }
        String raw = values[0];
        if (!AsciiDigits.isAsciiDigits(raw)) {
            throw new PlanningFailure.InvalidSchedule();
        }
        try {
            return Long.parseLong(raw);
        } catch (NumberFormatException error) {
            throw new PlanningFailure.InvalidSchedule();
        }
    }
}
