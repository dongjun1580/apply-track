package com.applytrack.maildemo.adapter;

import com.applytrack.maildemo.application.DemoMailbox;
import com.applytrack.maildemo.application.MailDemo;
import com.applytrack.maildemo.application.MailDemoService;
import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

@EnableScheduling
@Configuration
class MailDemoConfiguration {
    @Bean
    ThreadPoolTaskScheduler mailDemoScheduler() {
        var scheduler = new ThreadPoolTaskScheduler();
        scheduler.setThreadNamePrefix("mail-demo-");
        return scheduler;
    }

    @Bean
    MailDemo mailDemo(DemoMailbox mailbox, Clock clock) {
        return new MailDemoService(mailbox, clock);
    }
}
