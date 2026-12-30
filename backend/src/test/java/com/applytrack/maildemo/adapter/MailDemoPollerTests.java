package com.applytrack.maildemo.adapter;

import com.applytrack.maildemo.application.MailDemo.Status;
import com.applytrack.maildemo.application.MailDemoService;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class MailDemoPollerTests {
    @Test
    void refreshesDueOnlyAndPreservesReviewWithoutReconnecting() {
        var store = new InMemoryDemoMailbox();
        var start = Instant.parse("2026-12-30T00:00:00Z");
        var owner = UUID.randomUUID();
        var second = UUID.randomUUID();
        var initial = new MailDemoService(store, Clock.fixed(start, ZoneOffset.UTC));
        initial.connect(owner);
        initial.decide(owner, "1", Status.REVIEWED);
        initial.sync(owner, true);
        initial.connect(second);
        initial.disconnect(second);
        var early = new MailDemoService(store, Clock.fixed(start.plusSeconds(59), ZoneOffset.UTC));
        new MailDemoPoller(early).refreshDueInboxes();
        assertTrue(store.read(owner).failed());
        var due = new MailDemoService(store, Clock.fixed(start.plusSeconds(60), ZoneOffset.UTC));
        new MailDemoPoller(due).refreshDueInboxes();
        var inbox = store.read(owner);
        assertEquals(start.plusSeconds(60), inbox.lastSuccessAt());
        assertFalse(inbox.failed());
        assertEquals(4, inbox.messages().size());
        assertEquals(Status.REVIEWED, inbox.messages().getFirst().status());
        assertFalse(store.read(second).connected());
    }
}
