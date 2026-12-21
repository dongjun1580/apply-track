package com.applytrack.planning.adapter.web;

import com.applytrack.planning.application.PlanningOperations;
import com.applytrack.planning.application.PlanningService;
import com.applytrack.planning.application.PlanningStore;
import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class PlanningConfiguration {
    @Bean
    PlanningOperations planningOperations(PlanningStore store, Clock clock) {
        return new PlanningService(store, clock);
    }
}
