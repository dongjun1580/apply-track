package com.applytrack.preparation.adapter.web;

import com.applytrack.extraction.application.parser.CaptureOcrProvider;
import com.applytrack.files.application.ReadyFileQuery;
import com.applytrack.preparation.application.PreparationOperations;
import com.applytrack.preparation.application.PreparationService;
import com.applytrack.preparation.application.PreparationStore;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class PreparationConfiguration {
    @Bean
    PreparationOperations preparationOperations(
            PreparationStore store,
            ReadyFileQuery files,
            ObjectProvider<CaptureOcrProvider> ocr,
            @Value("${applytrack.extraction.enabled:true}") boolean extractionEnabled
    ) {
        return new PreparationService(store, files, ocr.getIfAvailable(), extractionEnabled);
    }
}
