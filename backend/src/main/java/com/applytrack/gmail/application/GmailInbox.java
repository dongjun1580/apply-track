package com.applytrack.gmail.application;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface GmailInbox {
    enum Result { PASSED, FAILED, LOOKUP, UNKNOWN }
    record Message(String id, String subject, Result result, UUID applicationId, boolean ignored) {}
    record View(Instant lastSuccessAt, boolean failed, boolean hasMore, List<Message> messages) {}

    View get(UUID owner);
    View sync(UUID owner);
    View link(UUID owner, String id, UUID applicationId);
    View ignore(UUID owner, String id);

    interface Grants {
        GmailConsent.Access activeAccess(UUID owner);
        void reject(UUID owner, GmailConsent.Access rejected);
    }

    interface Source {
        Page fetch(GmailConsent.Access access, String pageToken, Instant after, Instant before);
    }
    record Page(List<Sample> items, String nextPageToken) {}
    record Sample(String id, String subject, String snippet) {}

    final class GrantRejected extends RuntimeException {}
    final class Conflict extends RuntimeException {}
    final class Missing extends RuntimeException {}
}
