package com.applytrack.gmail.application;

import com.applytrack.applications.application.ApplicationFailure;
import com.applytrack.applications.application.ApplicationStore;
import com.applytrack.applications.application.ApplicationView;
import com.applytrack.gmail.application.GmailInbox.*;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class GmailInboxServiceTests {
    private final Clock clock = mock(Clock.class);
    private final ApplicationStore applications = mock(ApplicationStore.class);
    private final Instant now = Instant.parse("2026-12-30T02:00:00Z");
    private final UUID owner = UUID.randomUUID();
    private GmailConsent.Access grant = () -> now.plusSeconds(3600);

    private GmailInboxService service(Source source) {
        when(clock.instant()).thenReturn(now);
        var grants = mock(Grants.class);
        when(grants.activeAccess(owner)).thenAnswer(call -> grant);
        return new GmailInboxService(grants, source, applications, clock);
    }

    @Test
    void retriesSamePageAndCommitsOnlyCompletedWindow() {
        var calls = new AtomicInteger();
        var sample = new Sample("1", "서류", "서류 전형에 합격하셨습니다.");
        var inbox = service((access, cursor, lower, upper) -> {
            assertSame(grant, access);
            assertEquals(now, upper);
            assertEquals(now.minusSeconds(30L * 86400), lower);
            if (calls.getAndIncrement() == 0) {
                assertNull(cursor);
                return new Page(List.of(sample), "second");
            }
            assertEquals("second", cursor);
            if (calls.get() == 2) throw new IllegalStateException();
            return new Page(List.of(sample, new Sample("2", "", "면접 전형에 불합격하셨습니다.")), null);
        });
        var first = inbox.sync(owner);
        assertTrue(first.hasMore());
        assertNull(first.lastSuccessAt());
        assertEquals(Result.PASSED, first.messages().getFirst().result());
        inbox.ignore(owner, "1");
        when(clock.instant()).thenReturn(now.plusSeconds(90));
        var failed = inbox.sync(owner);
        assertTrue(failed.failed());
        assertTrue(failed.hasMore());
        assertNull(failed.lastSuccessAt());
        var done = inbox.sync(owner);
        assertFalse(done.failed());
        assertFalse(done.hasMore());
        assertEquals(now, done.lastSuccessAt());
        assertEquals(2, done.messages().size());
        assertTrue(done.messages().getFirst().ignored());
        assertEquals(Result.FAILED, done.messages().getLast().result());
        assertFalse(done.messages().getLast().subject().isBlank());
    }

    @Test
    void decisionsRequireSubmittedOwnerAndActiveGrant() {
        var target = UUID.randomUUID();
        var inbox = service((a, p, l, u) -> new Page(List.of(new Sample("m", "메일", "")), null));
        inbox.sync(owner);
        assertThrows(Conflict.class, () -> inbox.get(UUID.randomUUID()));
        var view = mock(ApplicationView.class);
        when(applications.detail(owner, target)).thenThrow(new ApplicationFailure.Missing()).thenReturn(view);
        assertThrows(Missing.class, () -> inbox.link(owner, "m", target));
        when(view.submissionStatus()).thenReturn("PREPARING", "SUBMITTED");
        assertThrows(Conflict.class, () -> inbox.link(owner, "m", target));
        var linked = inbox.link(owner, "m", target);
        assertEquals(target, linked.messages().getFirst().applicationId());
        assertEquals(linked, inbox.link(owner, "m", target));
        assertThrows(Conflict.class, () -> inbox.ignore(owner, "m"));
        grant = null;
        assertThrows(Conflict.class, () -> inbox.get(owner));
        grant = () -> now.plusSeconds(3600);
        assertTrue(inbox.get(owner).messages().isEmpty());
    }

    @Test
    void rejectsResponseAfterReconnect() {
        var inbox = service((a, p, l, u) -> {
            grant = () -> now.plusSeconds(10);
            return new Page(List.of(new Sample("x", "old", "")), null);
        });
        assertThrows(Conflict.class, () -> inbox.sync(owner));
        assertTrue(inbox.get(owner).messages().isEmpty());
    }

    @Test
    void separatesLookupAndRejectsAmbiguousResults() {
        var samples = List.of("불 합격하셨습니다.", "미합격하셨습니다.", "‘합격하셨습니다.’",
                "서류 합격하셨습니다. 면접 불합격하셨습니다.", "전형 결과를 홈페이지에서 확인해 주세요.");
        var inbox = service((a, p, l, u) -> new Page(IntStream.range(0, samples.size())
                .mapToObj(i -> new Sample("m" + i, "결과 안내", samples.get(i))).toList(), null));
        assertEquals(List.of(Result.UNKNOWN, Result.UNKNOWN, Result.UNKNOWN, Result.UNKNOWN, Result.LOOKUP),
                inbox.sync(owner).messages().stream().map(Message::result).toList());
    }

    @Test
    void capsMessagesAndKeepsNewestPagesAheadOfPreviousWindow() {
        var calls = new AtomicInteger();
        var inbox = service((a, p, l, u) -> switch (calls.getAndIncrement()) {
            case 0 -> new Page(IntStream.range(0, 100).mapToObj(i -> new Sample("x" + i, "old", "")).toList(), null);
            case 1 -> new Page(List.of(new Sample("first", "new", "")), "next");
            default -> new Page(List.of(new Sample("second", "new", "")), null);
        });
        inbox.sync(owner);
        inbox.sync(owner);
        var done = inbox.sync(owner);
        assertEquals(100, done.messages().size());
        assertEquals("first", done.messages().getFirst().id());
        assertEquals("second", done.messages().get(1).id());
    }
}
