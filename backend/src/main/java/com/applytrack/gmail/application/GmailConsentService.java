package com.applytrack.gmail.application;

import java.time.Clock;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

public final class GmailConsentService implements GmailConsent, GmailInbox.Grants {
    private static final class Attempt {
        final String session;
        final Instant deadline;
        final Pending grant;
        boolean claimed;
        Attempt(String session, Instant deadline, Pending grant) {
            this.session = session;
            this.deadline = deadline;
            this.grant = grant;
        }
    }
    private final ConcurrentHashMap<UUID, Attempt> attempts = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<UUID, Access> tokens = new ConcurrentHashMap<>();
    private final Clock clock;
    private final Provider provider;

    public GmailConsentService(Clock clock, Provider provider) {
        this.clock = clock;
        this.provider = provider;
    }

    public void purge() {
        var now = clock.instant();
        attempts.values().removeIf(a -> !a.deadline.isAfter(now));
        tokens.values().removeIf(t -> !t.expiresAt().isAfter(now));
    }

    @Override
    public Access activeAccess(UUID owner) {
        var token = tokens.get(owner);
        return provider.enabled() && token != null && token.expiresAt().isAfter(clock.instant()) ? token : null;
    }

    @Override
    public void reject(UUID owner, Access rejected) {
        // An older request can finish after the user has connected again.
        tokens.computeIfPresent(owner, (key, current) -> current == rejected ? null : current);
    }

    public Status status(UUID owner) {
        Access current = activeAccess(owner);
        return new Status(provider.enabled(), current != null, current == null ? null : current.expiresAt());
    }

    public synchronized Start start(UUID owner, String session) {
        if (!provider.enabled() || status(owner).connected()) return null;
        var grant = provider.begin();
        attempts.put(owner, new Attempt(session, clock.instant().plusSeconds(300), grant));
        return new Start(grant.url());
    }

    public Result finish(UUID owner, String session, String state, String code, String error) {
        Attempt attempt;
        synchronized (this) {
            attempt = attempts.get(owner);
            if (attempt == null || attempt.claimed || !attempt.session.equals(session)
                    || !attempt.grant.state().equals(state) || !attempt.deadline.isAfter(clock.instant())) return Result.FAILED;
            attempt.claimed = true;
        }
        try {
            if (error != null) return code == null && "access_denied".equals(error) ? Result.CANCELLED : Result.FAILED;
            if (code == null || code.isBlank() || code.length() > 4096) return Result.FAILED;
            var token = attempt.grant.exchange(code);
            synchronized (this) {
                if (token == null || !token.expiresAt().isAfter(clock.instant())
                        || !attempt.deadline.isAfter(clock.instant()) || attempts.get(owner) != attempt) return Result.FAILED;
                tokens.put(owner, token);
                return Result.CONNECTED;
            }
        } catch (RuntimeException failure) {
            return Result.FAILED;
        } finally {
            attempts.remove(owner, attempt);
        }
    }

    public synchronized Status disconnect(UUID owner) {
        attempts.remove(owner);
        tokens.remove(owner);
        return status(owner);
    }
}
