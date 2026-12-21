package com.applytrack.planning.domain;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;

public final class ScheduleTime {
    private ScheduleTime() {
    }

    public static OffsetDateTime parse(String raw) {
        if (raw == null || raw.isBlank()) {
            throw new IllegalArgumentException("startsAt is required");
        }
        OffsetDateTime parsed;
        try {
            parsed = OffsetDateTime.parse(raw);
        } catch (DateTimeParseException error) {
            throw new IllegalArgumentException("startsAt must be an ISO offset datetime");
        }
        return normalize(parsed);
    }

    public static OffsetDateTime normalize(OffsetDateTime value) {
        if (value == null) {
            throw new IllegalArgumentException("startsAt is required");
        }
        if (value.getYear() < 1 || value.getYear() > 9999) {
            throw new IllegalArgumentException("startsAt year must be 1 to 9999");
        }
        OffsetDateTime utc = value.withOffsetSameInstant(ZoneOffset.UTC);
        utc = utc.withNano(utc.getNano() / 1000 * 1000);
        if (utc.getYear() < 1 || utc.getYear() > 9999) {
            throw new IllegalArgumentException("startsAt year must be 1 to 9999 in UTC");
        }
        return utc;
    }

    public static String timeZone(String value) {
        if (!PlanningLimits.TIME_ZONE.equals(value)) {
            throw new IllegalArgumentException("timeZone must be Asia/Seoul");
        }
        return PlanningLimits.TIME_ZONE;
    }
}
