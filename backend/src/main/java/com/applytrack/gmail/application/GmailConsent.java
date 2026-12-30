package com.applytrack.gmail.application;

import java.util.UUID;
import java.time.Instant;

public interface GmailConsent {
    record Status(boolean enabled, boolean connected, Instant expiresAt) {}
    record Start(String authorizationUrl) {}
    enum Result { CONNECTED, CANCELLED, FAILED }
    Status status(UUID owner);
    Start start(UUID owner, String session);
    Result finish(UUID owner, String session, String state, String code, String error);
    Status disconnect(UUID owner);

    interface Provider {
        boolean enabled();
        Pending begin();
    }

    interface Pending {
        String state();
        String url();
        Access exchange(String code);
    }

    interface Access {
        Instant expiresAt();
    }
}
