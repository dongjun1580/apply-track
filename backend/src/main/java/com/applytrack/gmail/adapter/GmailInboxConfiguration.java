package com.applytrack.gmail.adapter;

import com.applytrack.applications.application.ApplicationStore;
import com.applytrack.gmail.application.GmailConsentService;
import com.applytrack.gmail.application.GmailInbox;
import com.applytrack.gmail.application.GmailInboxService;
import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.Scheduled;

@Configuration
class GmailInboxConfiguration {
    @Bean
    GmailInboxService gmailInbox(GmailConsentService consent, GmailInbox.Source source, ApplicationStore store, Clock clock) {
        return new GmailInboxService(consent::activeAccess, source, store, clock);
    }

    @Bean
    InboxCleanup gmailInboxCleanup(GmailInboxService inbox) { return new InboxCleanup(inbox); }

    record InboxCleanup(GmailInboxService inbox) {
        @Scheduled(fixedDelay = 60000, scheduler = "mailDemoScheduler")
        public void purge() { inbox.purge(); }
    }
}
