package com.applytrack.maildemo.application;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface MailDemo {
    enum Result { PASSED, FAILED, LOOKUP, UNKNOWN }
    enum Status { PENDING, REVIEWED, IGNORED }

    record Message(String id, String subject, Result result, Status status) {}
    record Inbox(boolean connected, Instant lastSuccessAt, boolean failed, List<Message> messages) {
        public Inbox {
            messages = List.copyOf(messages);
        }

        public static Inbox disconnected() {
            return new Inbox(false, null, false, List.of());
        }
    }

    void syncConnected();
    Inbox get(UUID owner);
    Inbox connect(UUID owner);
    Inbox disconnect(UUID owner);
    Inbox sync(UUID owner, boolean simulateFailure);
    Inbox decide(UUID owner, String id, Status status);

    final class Conflict extends RuntimeException {}
    final class MissingMessage extends RuntimeException {}
}
