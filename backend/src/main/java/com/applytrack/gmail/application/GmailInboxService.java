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
import java.util.regex.Pattern;

public final class GmailInboxService implements GmailInbox, GmailAuto {
    private static final int COMPANY_LIMIT = 5;
    private static final int LIMIT = 100;
    private static final Pattern ID = Pattern.compile("[A-Za-z0-9_-]{1,64}");
    private final ConcurrentHashMap<UUID, Box> boxes = new ConcurrentHashMap<>();
    private final Grants grants;
    private final Source source;
    private final ApplicationStore applications;
    private final Clock clock;

    public GmailInboxService(Grants grants, Source source, ApplicationStore applications, Clock clock) {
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
        AutoPlan plan;

        Box(Access access) { grant = new WeakReference<>(access); }

        View view() {
            return new View(success, failed, cursor != null, List.copyOf(items.values()));
        }
    }

    // A new plan is created on every off -> on transition, invalidating previous in-flight reads.
    private static final class AutoPlan {
        Instant next;
        int failures;

        AutoPlan(Instant now) { next = now; }

        AutoStatus status() { return new AutoStatus(true, next == null, next, failures); }

        void completed(Instant now, boolean more) {
            failures = 0;
            next = now.plusSeconds(more ? 5 : 600);
        }

        void failed(Instant now) {
            if (failures < Integer.MAX_VALUE) failures++;
            next = now.plusSeconds(Math.min(600, 60L << Math.min(4, failures - 1)));
        }
    }

    @Override
    public AutoStatus autoStatus(UUID owner) {
        Box box = boxes.get(owner);
        if (box == null) return AutoStatus.OFF;
        synchronized (box) {
            Access active = grants.activeAccess(owner);
            return active != null && active == box.grant.get() && box.plan != null
                    ? box.plan.status() : AutoStatus.OFF;
        }
    }

    @Override
    public AutoStatus enable(UUID owner) {
        Box box = box(owner);
        synchronized (box) {
            check(owner, box);
            if (box.plan == null) box.plan = new AutoPlan(clock.instant());
            return box.plan.status();
        }
    }

    @Override
    public AutoStatus disable(UUID owner) {
        Box box = boxes.get(owner);
        if (box != null) synchronized (box) { box.plan = null; }
        return AutoStatus.OFF;
    }

    @Override
    public void pollDue() {
        boxes.forEach((owner, box) -> {
            AutoPlan plan;
            synchronized (box) {
                plan = box.plan;
                if (plan == null || plan.next == null || plan.next.isAfter(clock.instant()) || box.fetching) return;
            }
            try {
                syncPage(owner, box, plan);
            } catch (Conflict staleOrBusy) {
                // A manual fetch, grant change or opt-out won the race before this tick.
            }
        });
    }

    public void purge() {
        boxes.entrySet().removeIf(e -> {
            Access current = grants.activeAccess(e.getKey());
            return current == null || e.getValue().grant.get() != current;
        });
    }

    private Box box(UUID owner) {
        Box box = boxes.compute(owner, (key, previous) -> {
            Access current = grants.activeAccess(key);
            if (current == null) return null;
            return previous != null && previous.grant.get() == current ? previous : new Box(current);
        });
        if (box == null) throw new Conflict();
        return box;
    }

    private Access check(UUID owner, Box box) {
        Access current = grants.activeAccess(owner);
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
        return syncPage(owner, box(owner), null);
    }

    private View syncPage(UUID owner, Box box, AutoPlan scheduled) {
        Access access;
        Instant lower;
        Instant upper;
        synchronized (box) {
            access = check(owner, box);
            if (box.fetching) throw new Conflict();
            if (scheduled != null) {
                if (scheduled != box.plan || scheduled.next == null || scheduled.next.isAfter(clock.instant())) {
                    throw new Conflict();
                }
                scheduled.next = null;
            }
            upper = box.upper == null ? clock.instant() : box.upper;
            lower = box.success == null ? upper.minus(30, ChronoUnit.DAYS) : box.success;
            box.fetching = true;
        }
        try {
            // The HTTP fetch never holds the mailbox lock. Decisions made during I/O are preserved.
            Page page = source.fetch(access, box.cursor, lower, upper);
            synchronized (box) {
                check(owner, box);
                if (scheduled != null && scheduled != box.plan) throw new Conflict();
                box.upper = upper;
                merge(box, page);
                if (box.plan != null) box.plan.completed(clock.instant(), box.cursor != null);
                box.failed = false;
                return box.view();
            }
        } catch (GrantRejected rejected) {
            throw reject(owner, box, access);
        } catch (RuntimeException failure) {
            synchronized (box) {
                check(owner, box);
                if (scheduled != null && scheduled != box.plan) throw new Conflict();
                box.upper = lower.isBefore(upper) ? upper : null;
                if (scheduled != null) scheduled.failed(clock.instant());
                box.failed = true;
                return box.view();
            }
        } finally {
            synchronized (box) { box.fetching = false; }
        }
    }

    private Conflict reject(UUID owner, Box box, Access access) {
        synchronized (box) {
            grants.reject(owner, access);
            boxes.remove(owner, box);
        }
        return new Conflict();
    }

    @Override
    public CompanyView company(UUID owner, UUID applicationId) {
        Box box = box(owner);
        String company = submittedCompany(owner, applicationId);
        Access access;
        synchronized (box) {
            access = check(owner, box);
            if (box.fetching) throw new Conflict();
            box.fetching = true;
        }
        try {
            Instant upper = clock.instant();
            Page page = source.fetchCompany(access, company, upper.minus(30, ChronoUnit.DAYS), upper);
            synchronized (box) {
                check(owner, box);
                List<Sample> samples = page.items().stream().limit(COMPANY_LIMIT).toList();
                boolean more = page.nextPageToken() != null || page.items().size() > COMPANY_LIMIT;
                insert(box, samples);
                List<String> ids = samples.stream().map(Sample::id).distinct().filter(id -> {
                    Message message = box.items.get(id);
                    return message != null && !message.ignored()
                            && (message.applicationId() == null || applicationId.equals(message.applicationId()));
                }).toList();
                return new CompanyView(box.view(), ids, more);
            }
        } catch (GrantRejected rejected) {
            throw reject(owner, box, access);
        } catch (RuntimeException failure) {
            synchronized (box) { check(owner, box); }
            if (failure instanceof InvalidCompany invalid) throw invalid;
            throw new ProviderFailure();
        } finally {
            synchronized (box) { box.fetching = false; }
        }
    }

    private static void merge(Box box, Page page) {
        String next = page.nextPageToken();
        if (next != null && (next.isBlank() || next.length() > 2048 || next.equals(box.cursor))) {
            throw new IllegalArgumentException();
        }
        int added = insert(box, page.items());
        box.cursor = next;
        box.pageOffset = next == null ? 0 : Math.min(LIMIT, box.pageOffset + added);
        if (next == null) {
            box.success = box.upper;
            box.upper = null;
        }
    }

    // Company results stay behind the current sync window, including any pages yet to arrive.
    private static int insert(Box box, List<Sample> samples) {
        var additions = new LinkedHashMap<String, Message>();
        for (Sample sample : samples) {
            if (!ID.matcher(sample.id()).matches()) throw new IllegalArgumentException();
            if (box.items.containsKey(sample.id())) continue;
            String subject = sample.subject().strip();
            if (subject.isEmpty()) subject = "(제목 없음)";
            if (subject.length() > 200) {
                int end = Character.isHighSurrogate(subject.charAt(199)) ? 199 : 200;
                subject = subject.substring(0, end);
            }
            additions.putIfAbsent(sample.id(), new Message(sample.id(), subject, GmailResultClassifier.classify(sample), null, false));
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
        return additions.size();
    }

    @Override
    public View link(UUID owner, String id, UUID applicationId) {
        Box box = box(owner);
        submittedCompany(owner, applicationId);
        return decide(owner, box, id, applicationId);
    }

    @Override
    public View unlink(UUID owner, String id, UUID applicationId) {
        Box box = box(owner);
        submittedCompany(owner, applicationId);
        synchronized (box) {
            check(owner, box);
            var prior = box.items.get(id);
            if (prior == null) throw new Missing();
            // A delayed retry must never undo a later link to another application.
            if (prior.ignored() || (prior.applicationId() != null && !prior.applicationId().equals(applicationId))) {
                throw new Conflict();
            }
            box.items.put(id, new Message(id, prior.subject(), prior.result(), null, false));
            return box.view();
        }
    }

    private String submittedCompany(UUID owner, UUID applicationId) {
        try {
            var application = applications.detail(owner, applicationId);
            if (!"SUBMITTED".equals(application.submissionStatus())) throw new Conflict();
            var submitted = application.submittedPosting();
            return submitted == null ? application.companyName() : submitted.companyName();
        } catch (ApplicationFailure.Missing missing) {
            throw new Missing();
        }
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
