package com.applytrack.maildemo.application;

import java.util.List;
import java.util.UUID;
import java.util.function.UnaryOperator;

public interface DemoMailbox {
    List<UUID> connectedOwners();
    MailDemo.Inbox read(UUID owner);

    // Apply one change atomically per owner, discarding disconnected inboxes.
    MailDemo.Inbox update(UUID owner, UnaryOperator<MailDemo.Inbox> change);

    List<MailDemo.Message> samples();
}
