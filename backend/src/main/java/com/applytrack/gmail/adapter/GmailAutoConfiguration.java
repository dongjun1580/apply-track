package com.applytrack.gmail.adapter;

import com.applytrack.gmail.application.GmailAuto;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

@Configuration
@EnableScheduling
class GmailAutoConfiguration {
    @Bean
    ThreadPoolTaskScheduler gmailAutoScheduler() {
        var scheduler = new ThreadPoolTaskScheduler();
        scheduler.setThreadNamePrefix("gmail-auto-");
        return scheduler;
    }

    @Bean
    GmailPoller gmailPoller(GmailAuto auto) { return new GmailPoller(auto); }

    record GmailPoller(GmailAuto auto) {
        @Scheduled(fixedDelay = 5000, scheduler = "gmailAutoScheduler")
        public void tick() { auto.pollDue(); }
    }
}
