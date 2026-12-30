package com.applytrack.gmail.adapter;

import com.applytrack.gmail.application.GmailConsentService;
import java.time.Clock;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.oauth2.client.endpoint.RestClientAuthorizationCodeTokenResponseClient;

@Configuration
class GmailConfiguration {
    @Bean
    GmailConsentService gmailConsent(Clock clock,
            @Value("${GMAIL_CONSENT_ENABLED:false}") boolean enabled,
            @Value("${applytrack.google.client-id:}") String id,
            @Value("${applytrack.google.client-secret:}") String secret,
            @Value("${GMAIL_REDIRECT_URI:http://localhost:8080/api/gmail/callback}") String callback) {
        return new GmailConsentService(clock, new GoogleConsentClient(enabled, id, secret, callback,
                new RestClientAuthorizationCodeTokenResponseClient()));
    }

    @Bean
    Cleanup gmailConsentCleanup(GmailConsentService service) { return new Cleanup(service); }

    record Cleanup(GmailConsentService service) {
        @Scheduled(fixedDelay = 60000, scheduler = "mailDemoScheduler")
        public void expire() { service.purge(); }
    }
}
