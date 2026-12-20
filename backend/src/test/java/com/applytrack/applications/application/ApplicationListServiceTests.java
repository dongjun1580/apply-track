package com.applytrack.applications.application;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ApplicationListServiceTests {
    private static final Instant NOW = Instant.parse("2026-12-21T09:00:00Z");

    @Test
    void capturesClockOnceAndUsesAsiaSeoulEvenWhenClockZoneIsUtc() {
        var clock = new CountingClock(Clock.fixed(NOW, ZoneOffset.UTC));
        var store = new RecordingStore();
        var service = new ApplicationService(store, clock);
        var owner = UUID.randomUUID();

        service.list(owner, new ApplicationListQuery(0, 20, "PREPARING", "DEADLINE", "TODAY"));

        assertThat(clock.instantCalls).isEqualTo(1);
        assertThat(store.now).isEqualTo(NOW);
        assertThat(store.todayKst).isEqualTo(LocalDate.of(2026, 12, 21));
        assertThat(store.query.submissionStatus()).isEqualTo("PREPARING");
        assertThat(store.query.sort()).isEqualTo("DEADLINE");
        assertThat(store.query.deadline()).isEqualTo("TODAY");
    }

    @Test
    void seoulDateCanDifferFromUtcDateAtTheCapturedInstant() {
        Instant lateUtc = Instant.parse("2026-12-21T16:00:00Z");
        var clock = new CountingClock(Clock.fixed(lateUtc, ZoneOffset.UTC));
        var store = new RecordingStore();
        var service = new ApplicationService(store, clock);

        service.list(UUID.randomUUID(), new ApplicationListQuery(0, 20, null, null, null));

        assertThat(clock.instantCalls).isEqualTo(1);
        assertThat(store.todayKst).isEqualTo(LocalDate.of(2026, 12, 22));
    }

    private static final class CountingClock extends Clock {
        private final Clock delegate;
        private int instantCalls;

        private CountingClock(Clock delegate) {
            this.delegate = delegate;
        }

        @Override
        public ZoneOffset getZone() {
            return (ZoneOffset) delegate.getZone();
        }

        @Override
        public Clock withZone(java.time.ZoneId zone) {
            return delegate.withZone(zone);
        }

        @Override
        public Instant instant() {
            instantCalls++;
            return delegate.instant();
        }
    }

    private static final class RecordingStore implements ApplicationStore {
        private ApplicationListQuery query;
        private Instant now;
        private LocalDate todayKst;

        @Override
        public ApplicationView save(UUID owner, ApplicationInput input) {
            throw new UnsupportedOperationException();
        }

        @Override
        public ApplicationView detail(UUID owner, UUID id) {
            throw new UnsupportedOperationException();
        }

        @Override
        public Results list(UUID owner, int page, int size, String status) {
            throw new UnsupportedOperationException();
        }

        @Override
        public Results list(UUID owner, ApplicationListQuery query, Instant now, LocalDate todayKst) {
            this.query = query;
            this.now = now;
            this.todayKst = todayKst;
            return new Results(List.of(), query.page(), query.size(), 0, 0);
        }

        @Override
        public ApplicationView confirmSubmission(UUID owner, UUID id, LocalDate submittedOn, long revision) {
            throw new UnsupportedOperationException();
        }

        @Override
        public ApplicationView edit(UUID owner, UUID id, ApplicationEditInput input, Instant now) {
            throw new UnsupportedOperationException();
        }

        @Override
        public void trash(UUID owner, UUID id, long revision, Instant now) {
            throw new UnsupportedOperationException();
        }

        @Override
        public ApplicationView restore(UUID owner, UUID id, long revision, Instant now) {
            throw new UnsupportedOperationException();
        }

        @Override
        public TrashResults listTrash(UUID owner, ApplicationTrashQuery query) {
            throw new UnsupportedOperationException();
        }
    }
}
