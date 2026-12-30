package com.applytrack.gmail.application;

import com.applytrack.applications.application.ApplicationFailure;
import com.applytrack.applications.application.ApplicationStore;
import com.applytrack.gmail.application.GmailConsent.Access;
import java.lang.ref.WeakReference;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Function;
import java.util.regex.Pattern;

public final class GmailInboxService implements GmailInbox {
    private static final int LIMIT = 100;
    private static final Pattern ID = Pattern.compile("[A-Za-z0-9_-]{1,64}");
    private final ConcurrentHashMap<UUID, Box> boxes = new ConcurrentHashMap<>();
    private final Function<UUID, Access> grants;
    private final Source source;
    private final ApplicationStore applications;
    private final Clock clock;

    public GmailInboxService(Function<UUID, Access> grants, Source source, ApplicationStore applications, Clock clock) {
        this.grants = grants;
        this.source = source;
        this.applications = applications;
        this.clock = clock;
    }

    private static final class Box {
        final WeakReference<Access> grant;
        LinkedHashMap<String, Message> items = new LinkedHashMap<>();
        Instant success;
        Instant upper;
        String cursor;
        int pageOffset;
        boolean failed;
        boolean fetching;

        Box(Access access) { grant = new WeakReference<>(access); }

        View view() {
            return new View(success, failed, cursor != null, List.copyOf(items.values()));
        }
    }

    public void purge() {
        boxes.entrySet().removeIf(e -> {
            Access current = grants.apply(e.getKey());
            return current == null || e.getValue().grant.get() != current;
        });
    }

    private Box box(UUID owner) {
        Box box = boxes.compute(owner, (key, previous) -> {
            Access current = grants.apply(key);
            if (current == null) return null;
            return previous != null && previous.grant.get() == current ? previous : new Box(current);
        });
        if (box == null) throw new Conflict();
        return box;
    }

    private Access check(UUID owner, Box box) {
        Access current = grants.apply(owner);
        if (current == null || box.grant.get() != current || boxes.get(owner) != box) throw new Conflict();
        return current;
    }

    @Override
    public View get(UUID owner) {
        Box box = box(owner);
        synchronized (box) {
            check(owner, box);
            return box.view();
        }
    }

    @Override
    public View sync(UUID owner) {
        Box box = box(owner);
        Access access;
        Instant lower;
        synchronized (box) {
            access = check(owner, box);
            if (box.fetching) throw new Conflict();
            if (box.upper == null) box.upper = clock.instant();
            lower = box.success == null ? box.upper.minus(30, ChronoUnit.DAYS) : box.success;
            box.fetching = true;
        }
        try {
            // The HTTP fetch never holds the mailbox lock. Decisions made during I/O are preserved.
            Page page = source.fetch(access, box.cursor, lower, box.upper);
            synchronized (box) {
                check(owner, box);
                merge(box, page);
                box.failed = false;
                return box.view();
            }
        } catch (RuntimeException failure) {
            synchronized (box) {
                check(owner, box);
                box.failed = true;
                return box.view();
            }
        } finally {
            synchronized (box) { box.fetching = false; }
        }
    }

    private static void merge(Box box, Page page) {
        String next = page.nextPageToken();
        if (next != null && (next.isBlank() || next.length() > 2048 || next.equals(box.cursor))) {
            throw new IllegalArgumentException();
        }
        var additions = new LinkedHashMap<String, Message>();
        for (Sample sample : page.items()) {
            if (!ID.matcher(sample.id()).matches()) throw new IllegalArgumentException();
            if (box.items.containsKey(sample.id())) continue;
            String subject = sample.subject().strip();
            if (subject.isEmpty()) subject = "(제목 없음)";
            if (subject.length() > 200) {
                int end = Character.isHighSurrogate(subject.charAt(199)) ? 199 : 200;
                subject = subject.substring(0, end);
            }
            additions.putIfAbsent(sample.id(), new Message(sample.id(), subject, classify(sample), null, false));
        }
        var merged = new LinkedHashMap<String, Message>();
        int index = 0;
        for (Message existing : box.items.values()) {
            if (index++ == box.pageOffset) merged.putAll(additions);
            merged.put(existing.id(), existing);
        }
        merged.putAll(additions);
        while (merged.size() > LIMIT) merged.pollLastEntry();
        box.items = merged;
        box.cursor = next;
        box.pageOffset = next == null ? 0 : Math.min(LIMIT, box.pageOffset + additions.size());
        if (next == null) {
            box.success = box.upper;
            box.upper = null;
        }
    }

    private static final Pattern PASS = Pattern.compile("(?:^| )합격하셨습니다(?=[.!。]| |$)");
    private static final Pattern FAIL = Pattern.compile("(?:^| )불합격하셨습니다(?=[.!。]| |$)");
    private static final Pattern AMBIGUOUS = Pattern.compile("정정|오발송|취소|예시|경우|여부|아닙|아니|않|미 ?합격|불 합격|[?＞>“”‘’「」『』'\"]");
    private static final Pattern LOOKUP = Pattern.compile("결과.{0,40}(?:사이트|홈페이지|페이지).{0,32}확인");

    private static Result classify(Sample sample) {
        String text = (sample.subject() + ". " + (sample.snippet() == null ? "" : sample.snippet())).strip()
                .replaceAll("\\s+", " ");
        boolean lookup = LOOKUP.matcher(text).find();
        boolean pass = PASS.matcher(text).find();
        boolean fail = FAIL.matcher(text).find();
        if (AMBIGUOUS.matcher(text).find() || pass && fail || lookup && (pass || fail)) return Result.UNKNOWN;
        if (lookup) return Result.LOOKUP;
        if (pass) return text.contains("불합격") ? Result.UNKNOWN : Result.PASSED;
        return fail ? Result.FAILED : Result.UNKNOWN;
    }

    @Override
    public View link(UUID owner, String id, UUID applicationId) {
        Box box = box(owner);
        try {
            if (!"SUBMITTED".equals(applications.detail(owner, applicationId).submissionStatus())) throw new Conflict();
        } catch (ApplicationFailure.Missing missing) {
            throw new Missing();
        }
        return decide(owner, box, id, applicationId);
    }

    @Override
    public View ignore(UUID owner, String id) {
        return decide(owner, box(owner), id, null);
    }

    private View decide(UUID owner, Box box, String id, UUID applicationId) {
        synchronized (box) {
            check(owner, box);
            var prior = box.items.get(id);
            if (prior == null) throw new Missing();
            var updated = new Message(id, prior.subject(), prior.result(), applicationId, applicationId == null);
            if ((prior.ignored() || prior.applicationId() != null) && !updated.equals(prior)) throw new Conflict();
            box.items.put(id, updated);
            return box.view();
        }
    }
}
