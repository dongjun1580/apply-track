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

class GmailAutoTests {
    private final UUID owner = UUID.randomUUID();
    private final UUID other = UUID.randomUUID();
    private final Clock clock = mock(Clock.class);
    private Instant now = Instant.parse("2026-12-30T10:00:00Z");
    private GmailConsent.Access grant = () -> Instant.MAX;
    private final AtomicInteger reads = new AtomicInteger();
    private final Page last = new Page(List.of(new Sample("id1", "subject", "")), null);
    private GmailInboxService inbox;

    private void setup(Source source) {
        when(clock.instant()).thenAnswer(call -> now);
        var grants = mock(Grants.class);
        when(grants.activeAccess(owner)).thenAnswer(call -> grant);
        inbox = new GmailInboxService(grants, (a, p, l, u) -> {
            reads.incrementAndGet();
            return source.fetch(a, p, l, u);
        }, mock(ApplicationStore.class), clock);
    }

    @Test
    void onlyOptedInOwnerRunsOnePagePerTickAndSchedulesFromCompletion() {
        setup((a, cursor, lower, upper) -> {
            assertTrue(inbox.autoStatus(owner).running());
            assertNull(inbox.autoStatus(owner).nextCheckAt());
            assertThrows(Conflict.class, () -> inbox.sync(owner));
            inbox.pollDue();
            if (reads.get() == 1) return new Page(List.of(), "page2");
            if (reads.get() == 2) assertEquals("page2", cursor);
            now = now.plusSeconds(3);
            return last;
        });
        inbox.get(owner);
        inbox.pollDue();
        assertEquals(0, reads.get());
        assertEquals(now, inbox.enable(owner).nextCheckAt());
        assertFalse(inbox.autoStatus(other).enabled());
        assertThrows(Conflict.class, () -> inbox.enable(other));
        inbox.pollDue();
        assertEquals(now.plusSeconds(5), inbox.enable(owner).nextCheckAt());
        inbox.pollDue();
        assertEquals(1, reads.get());
        now = now.plusSeconds(5);
        inbox.pollDue();
        assertEquals(now.plusSeconds(600), inbox.autoStatus(owner).nextCheckAt());
        now = now.plusSeconds(599);
        inbox.pollDue();
        assertEquals(2, reads.get());
        now = now.plusSeconds(1);
        inbox.pollDue();
        assertEquals(3, reads.get());
        assertFalse(inbox.disable(owner).enabled());
        now = now.plusSeconds(601);
        inbox.pollDue();
        assertEquals(3, reads.get());
        assertEquals(1, inbox.get(owner).messages().size());
    }

    @Test
    void boundedBackoffResetsAfterRecovery() {
        setup((a, cursor, lower, upper) -> {
            if (reads.get() <= 6) throw new IllegalStateException();
            return last;
        });
        inbox.enable(owner);
        for (int seconds : new int[]{60, 120, 240, 480, 600, 600}) {
            inbox.pollDue();
            var status = inbox.autoStatus(owner);
            assertEquals(now.plusSeconds(seconds), status.nextCheckAt());
            assertEquals(reads.get(), status.failures());
            assertTrue(inbox.get(owner).failed());
            now = now.plusSeconds(seconds - 1);
            inbox.pollDue();
            assertEquals(status, inbox.autoStatus(owner));
            now = now.plusSeconds(1);
        }
        inbox.pollDue();
        assertEquals(0, inbox.autoStatus(owner).failures());
        assertFalse(inbox.get(owner).failed());
        assertEquals(now.plusSeconds(600), inbox.autoStatus(owner).nextCheckAt());
    }

    @Test
    void disablingThenReenablingDuringFetchDiscardsOldResult() {
        setup((a, cursor, lower, upper) -> {
            if (reads.get() == 1) {
                inbox.disable(owner);
                inbox.enable(owner);
            }
            return last;
        });
        inbox.enable(owner);
        inbox.pollDue();
        assertTrue(inbox.get(owner).messages().isEmpty());
        assertFalse(inbox.get(owner).failed());
        assertEquals(now, inbox.autoStatus(owner).nextCheckAt());
        inbox.pollDue();
        assertEquals(1, inbox.get(owner).messages().size());
    }

    @Test
    void replacedAndExpiredGrantsNeverInheritPolling() {
        setup((a, cursor, lower, upper) -> {
            grant = () -> Instant.MAX;
            return last;
        });
        inbox.enable(owner);
        inbox.pollDue();
        assertFalse(inbox.autoStatus(owner).enabled());
        assertTrue(inbox.get(owner).messages().isEmpty());
        inbox.pollDue();
        assertEquals(1, reads.get());
        inbox.enable(owner);
        grant = null;
        inbox.pollDue();
        assertFalse(inbox.autoStatus(owner).enabled());
        assertEquals(1, reads.get());
        assertFalse(inbox.disable(owner).enabled());
    }

    @Test
    void manualCheckSuppressesConcurrentAndRedundantAutomaticFetch() {
        setup((a, cursor, lower, upper) -> {
            inbox.pollDue();
            return last;
        });
        inbox.enable(owner);
        inbox.sync(owner);
        inbox.pollDue();
        assertEquals(1, reads.get());
        assertEquals(now.plusSeconds(600), inbox.autoStatus(owner).nextCheckAt());
    }
}
