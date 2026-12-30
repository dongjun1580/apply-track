package com.applytrack.maildemo.adapter;

import com.applytrack.maildemo.application.DemoMailbox;
import com.applytrack.maildemo.application.MailDemo;
import com.applytrack.maildemo.application.MailDemoService;
import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
class MailDemoConfiguration {
    @Bean
    MailDemo mailDemo(DemoMailbox mailbox, Clock clock) {
        return new MailDemoService(mailbox, clock);
    }
}
