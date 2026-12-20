package com.applytrack.preparation.adapter.web;

import com.applytrack.files.application.ReadyFileQuery;
import com.applytrack.preparation.application.PreparationOperations;
import com.applytrack.preparation.application.PreparationService;
import com.applytrack.preparation.application.PreparationStore;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class PreparationConfiguration {
    @Bean
    PreparationOperations preparationOperations(PreparationStore store, ReadyFileQuery files) {
        return new PreparationService(store, files);
    }
}
