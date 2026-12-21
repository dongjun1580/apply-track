package com.applytrack.planning.adapter.web;

import java.util.UUID;

public record CreateScheduleRequest(
        UUID requestId,
        UUID stageId,
        String title,
        String startsAt,
        String timeZone,
        String location,
        String joinUrl,
        String materials,
        String notes,
        String status
) {
}
