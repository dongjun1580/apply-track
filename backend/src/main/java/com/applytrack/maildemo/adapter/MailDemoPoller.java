package com.applytrack.maildemo.adapter;

import com.applytrack.maildemo.application.MailDemo;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
final class MailDemoPoller {
    private final MailDemo demo;

    MailDemoPoller(MailDemo demo) {
        this.demo = demo;
    }

    @Scheduled(fixedDelay = 5000, scheduler = "mailDemoScheduler")
    public void refreshDueInboxes() {
        demo.syncConnected();
    }
}
