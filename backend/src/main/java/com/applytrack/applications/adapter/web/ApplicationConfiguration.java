package com.applytrack.applications.adapter.web;

import com.applytrack.applications.application.ApplicationOperations;
import com.applytrack.applications.application.ApplicationService;
import com.applytrack.applications.application.ApplicationStore;
import java.time.Clock;
import java.time.ZoneId;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class ApplicationConfiguration {
    @Bean
    Clock applicationClock() {
        return Clock.system(ZoneId.of("Asia/Seoul"));
    }

    @Bean
    ApplicationOperations applicationOperations(ApplicationStore store, Clock clock) {
        return new ApplicationService(store, clock);
    }
}
