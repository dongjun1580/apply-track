package com.applytrack.progress.adapter.web;

import com.applytrack.progress.application.ProgressOperations;
import com.applytrack.progress.application.ProgressService;
import com.applytrack.progress.application.ProgressStore;
import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class ProgressConfiguration {
    @Bean
    ProgressOperations progressOperations(ProgressStore store, Clock clock) {
        return new ProgressService(store, clock);
    }
}
