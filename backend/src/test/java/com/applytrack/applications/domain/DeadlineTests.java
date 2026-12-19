package com.applytrack.applications.domain;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

class DeadlineTests {

    private static final ZoneId SEOUL = ZoneId.of("Asia/Seoul");

    @Test
    void unknownIsNotAssumedToBeOpenOrExpired() {
        var clock = at("2026-12-19T12:00:00Z");
        assertThat(Deadline.unknown().timingAt(clock)).isEqualTo(Deadline.Timing.UNKNOWN);
        assertThat(Deadline.open().timingAt(clock)).isEqualTo(Deadline.Timing.OPEN);
    }

    @Test
    void dateOnlyDeadlineExpiresAtTheNextLocalDayWithoutInventingAClosingTime() {
        var deadline = Deadline.onDate(LocalDate.of(2026, 12, 19));
        assertThat(deadline.timingAt(at("2026-12-19T14:59:59.999999999Z"))).isEqualTo(Deadline.Timing.TODAY);
        assertThat(deadline.timingAt(at("2026-12-19T15:00:00Z"))).isEqualTo(Deadline.Timing.EXPIRED);
        assertThat(deadline.closesAt()).isNull();
    }

    @Test
    void exactClosingTimeExpiresAtThatInstant() {
        var deadline = Deadline.atTime(OffsetDateTime.parse("2026-12-19T18:00:00+09:00"));
        assertThat(deadline.timingAt(at("2026-12-19T08:59:59Z"))).isEqualTo(Deadline.Timing.TODAY);
        assertThat(deadline.timingAt(at("2026-12-19T09:00:00Z"))).isEqualTo(Deadline.Timing.EXPIRED);
    }

    @Test
    void displayDateUsesTheProvidedClockZoneRatherThanTheInputOffset() {
        var deadline = Deadline.atTime(OffsetDateTime.parse("2026-12-20T00:30:00+09:00"));
        var now = Instant.parse("2026-12-19T14:00:00Z");
        assertThat(deadline.timingAt(Clock.fixed(now, SEOUL))).isEqualTo(Deadline.Timing.UPCOMING);
        assertThat(deadline.timingAt(Clock.fixed(now, ZoneId.of("UTC")))).isEqualTo(Deadline.Timing.TODAY);
    }

    @Test
    void deadlineKindsRejectMissingAndMixedValues() {
        assertThatIllegalArgumentException().isThrownBy(() -> Deadline.onDate(null));
        assertThatIllegalArgumentException().isThrownBy(() -> Deadline.atTime(null));
        assertThatIllegalArgumentException().isThrownBy(() -> new Deadline(
                Deadline.Kind.DATE, LocalDate.of(2026, 12, 19), OffsetDateTime.parse("2026-12-19T18:00:00+09:00")));
        assertThatIllegalArgumentException().isThrownBy(() -> new Deadline(
                Deadline.Kind.OPEN, LocalDate.of(2026, 12, 19), null));
        assertThatIllegalArgumentException().isThrownBy(() -> new Deadline(
                Deadline.Kind.UNKNOWN, null, OffsetDateTime.parse("2026-12-19T18:00:00+09:00")));
    }

    private static Clock at(String instant) {
        return Clock.fixed(Instant.parse(instant), SEOUL);
    }
}
