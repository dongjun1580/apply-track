package com.applytrack.maildemo.application;

import java.time.Clock;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.UUID;

public final class MailDemoService implements MailDemo {
    private final DemoMailbox mailbox;
    private final Clock clock;

    public MailDemoService(DemoMailbox mailbox, Clock clock) {
        this.mailbox = mailbox;
        this.clock = clock;
    }

    @Override
    public Inbox get(UUID owner) {
        return mailbox.read(owner);
    }

    @Override
    public Inbox connect(UUID owner) {
        return mailbox.update(owner, current -> current.connected() ? current : refresh(current));
    }

    @Override
    public Inbox disconnect(UUID owner) {
        return mailbox.update(owner, current -> Inbox.disconnected());
    }

    @Override
    public Inbox sync(UUID owner, boolean simulateFailure) {
        return mailbox.update(owner, current -> {
            if (!current.connected()) throw new Conflict();
            if (simulateFailure) return new Inbox(true, current.lastSuccessAt(), true, current.messages());
            return refresh(current);
        });
    }

    @Override
    public void syncConnected() {
        for (UUID owner : mailbox.connectedOwners()) {
            // A disconnect may have completed since the owner snapshot.
            mailbox.update(owner, current -> current.connected()
                    && !current.lastSuccessAt().plusSeconds(60).isAfter(clock.instant())
                    ? refresh(current) : current);
        }
    }

    private Inbox refresh(Inbox current) {
        var byId = new LinkedHashMap<String, Message>();
        current.messages().forEach(message -> byId.put(message.id(), message));
        mailbox.samples().forEach(message -> byId.putIfAbsent(message.id(), message));
        return new Inbox(true, clock.instant(), false, new ArrayList<>(byId.values()));
    }

    @Override
    public Inbox decide(UUID owner, String id, Status status) {
        if (status != Status.REVIEWED && status != Status.IGNORED) throw new IllegalArgumentException();
        return mailbox.update(owner, current -> {
            var messages = new ArrayList<>(current.messages());
            for (int index = 0; index < messages.size(); index++) {
                Message message = messages.get(index);
                if (!message.id().equals(id)) continue;
                if (message.status() == status) return current;
                if (message.status() != Status.PENDING) throw new Conflict();
                messages.set(index, new Message(id, message.subject(), message.result(), status));
                return new Inbox(true, current.lastSuccessAt(), current.failed(), messages);
            }
            throw new MissingMessage();
        });
    }
}
