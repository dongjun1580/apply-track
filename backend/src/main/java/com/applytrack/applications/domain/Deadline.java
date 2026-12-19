package com.applytrack.applications.domain;

import java.time.Clock;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Objects;

public record Deadline(Kind kind, LocalDate date, OffsetDateTime closesAt) {

    public Deadline {
        Objects.requireNonNull(kind, "Deadline kind is required");
        switch (kind) {
            case DATE -> {
                if (date == null || closesAt != null) {
                    throw new IllegalArgumentException("A date deadline requires only a date");
                }
            }
            case DATE_TIME -> {
                if (closesAt == null || date != null) {
                    throw new IllegalArgumentException("A timed deadline requires only an offset date-time");
                }
            }
            case OPEN, UNKNOWN -> {
                if (date != null || closesAt != null) {
                    throw new IllegalArgumentException("Open or unknown deadlines cannot specify a closing value");
                }
            }
        }
    }

    public static Deadline unknown() {
        return new Deadline(Kind.UNKNOWN, null, null);
    }

    public static Deadline open() {
        return new Deadline(Kind.OPEN, null, null);
    }

    public static Deadline onDate(LocalDate date) {
        return new Deadline(Kind.DATE, date, null);
    }

    public static Deadline atTime(OffsetDateTime closesAt) {
        return new Deadline(Kind.DATE_TIME, null, closesAt);
    }

    public Timing timingAt(Clock clock) {
        Objects.requireNonNull(clock, "Clock is required");
        if (kind == Kind.UNKNOWN) return Timing.UNKNOWN;
        if (kind == Kind.OPEN) return Timing.OPEN;

        var now = clock.instant();
        var today = LocalDate.ofInstant(now, clock.getZone());
        if (kind == Kind.DATE_TIME && !now.isBefore(closesAt.toInstant())) {
            return Timing.EXPIRED;
        }
        var closingDate = kind == Kind.DATE
                ? date
                : closesAt.atZoneSameInstant(clock.getZone()).toLocalDate();
        if (closingDate.isBefore(today)) return Timing.EXPIRED;
        if (closingDate.isEqual(today)) return Timing.TODAY;
        return Timing.UPCOMING;
    }

    public enum Kind { DATE, DATE_TIME, OPEN, UNKNOWN }

    public enum Timing { UPCOMING, TODAY, EXPIRED, OPEN, UNKNOWN }
}
