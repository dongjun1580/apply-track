package com.applytrack.gmail.application;

import java.time.Instant;
import java.util.UUID;

public interface GmailAuto {
    record AutoStatus(boolean enabled, boolean running, Instant nextCheckAt, int failures) {
        static final AutoStatus OFF = new AutoStatus(false, false, null, 0);
    }

    AutoStatus autoStatus(UUID owner);
    AutoStatus enable(UUID owner);
    AutoStatus disable(UUID owner);
    void pollDue();
}
