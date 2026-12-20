package com.applytrack.preparationsources.adapter.web;

import com.applytrack.files.application.ReadyFileQuery;
import com.applytrack.preparationsources.application.SourceSelectionService;
import com.applytrack.preparationsources.application.SourceSelectionStore;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class SourceSelectionConfiguration {
    @Bean
    SourceSelectionService sourceSelectionService(SourceSelectionStore store, ReadyFileQuery files) {
        return new SourceSelectionService(store, files);
    }
}
