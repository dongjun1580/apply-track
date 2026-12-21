package com.applytrack.progress.adapter.web;

import com.applytrack.progress.application.ProgressFailure;
import jakarta.servlet.http.HttpServletRequest;
import java.util.Map;

public final class StageRevisionQueryParser {
    private StageRevisionQueryParser() {
    }

    public static long parse(HttpServletRequest request) {
        Map<String, String[]> params = request.getParameterMap();
        if (params.size() != 1 || !params.containsKey("revision")) {
            throw new ProgressFailure.InvalidStage();
        }
        String[] values = params.get("revision");
        if (values == null || values.length != 1 || values[0] == null || values[0].isBlank()) {
            throw new ProgressFailure.InvalidStage();
        }
        String raw = values[0];
        if (!StagePageQueryParser.isAsciiDigits(raw)) {
            throw new ProgressFailure.InvalidStage();
        }
        try {
            return Long.parseLong(raw);
        } catch (NumberFormatException error) {
            throw new ProgressFailure.InvalidStage();
        }
    }
}
