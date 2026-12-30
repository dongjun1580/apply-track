package com.applytrack.gmail.application;

import com.applytrack.applications.application.ApplicationStore;
import com.applytrack.gmail.application.GmailInbox.*;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class GmailGrantExpiryTests {
    private record Grant(Instant expiresAt) implements GmailConsent.Access {}

    private final UUID owner = UUID.randomUUID();
    private final Clock clock = mock(Clock.class);
    private final Instant now = Instant.parse("2026-12-31T00:00:00Z");
    private final Instant expiry = now.plusSeconds(600);
    private final GmailConsentService consent = new GmailConsentService(clock, new GmailConsent.Provider() {
        public boolean enabled() { return true; }
        public GmailConsent.Pending begin() {
            return new GmailConsent.Pending() {
                public String state() { return "synthetic"; }
                public String url() { return "https://example.invalid/"; }
                public GmailConsent.Access exchange(String code) { return new Grant(expiry); }
            };
        }
    });

    private void connect() {
        when(clock.instant()).thenReturn(now);
        assertNotNull(consent.start(owner, "session"));
        assertEquals(GmailConsent.Result.CONNECTED, consent.finish(owner, "session", "synthetic", "ok", null));
    }

    @Test
    void expiresAtIsAbsentAtExactExpiry() {
        connect();
        assertEquals(new GmailConsent.Status(true, true, expiry), consent.status(owner));
        when(clock.instant()).thenReturn(expiry);
        assertEquals(new GmailConsent.Status(true, false, null), consent.status(owner));
    }

    @Test
    void rejectionStopsPollingAndClearsPageAndReviewState() {
        connect();
        var calls = new AtomicInteger();
        var inbox = new GmailInboxService(consent, (access, cursor, after, before) -> {
            if (calls.incrementAndGet() == 1) {
                return new Page(List.of(new Sample("id", "subject", "")), "page2");
            }
            throw new GrantRejected();
        }, mock(ApplicationStore.class), clock);
        inbox.enable(owner);
        inbox.pollDue();
        assertTrue(inbox.get(owner).hasMore());
        when(clock.instant()).thenReturn(now.plusSeconds(5));
        inbox.pollDue();
        assertFalse(inbox.autoStatus(owner).enabled());
        assertFalse(consent.status(owner).connected());
        assertThrows(Conflict.class, () -> inbox.get(owner));
        when(clock.instant()).thenReturn(now.plusSeconds(120));
        inbox.pollDue();
        assertEquals(2, calls.get());
        connect();
        assertFalse(inbox.get(owner).hasMore());
        assertTrue(inbox.get(owner).messages().isEmpty());
        assertNull(inbox.get(owner).lastSuccessAt());
    }

    @Test
    void staleRejectionCannotRemoveEqualReplacementGrantOrItsNewSchedule() {
        connect();
        var old = consent.activeAccess(owner);
        var inbox = new GmailInboxService[1];
        inbox[0] = new GmailInboxService(consent, (access, cursor, after, before) -> {
            consent.disconnect(owner);
            connect();
            inbox[0].enable(owner);
            throw new GrantRejected();
        }, mock(ApplicationStore.class), clock);
        assertThrows(Conflict.class, () -> inbox[0].sync(owner));
        assertEquals(old, consent.activeAccess(owner));
        assertNotSame(old, consent.activeAccess(owner));
        assertTrue(inbox[0].autoStatus(owner).enabled());
    }
}
