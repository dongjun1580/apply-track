package com.applytrack.planning.adapter.web;

import java.util.UUID;

public record UpdateScheduleRequest(
        Long revision,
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
