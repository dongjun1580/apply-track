package com.applytrack.extraction.adapter.web;

import com.applytrack.extraction.application.CaptureExtractionOperations;
import com.applytrack.extraction.application.CaptureExtractionService;
import com.applytrack.extraction.application.CaptureExtractionStore;
import com.applytrack.extraction.application.CaptureImageProbe;
import com.applytrack.extraction.application.ExtractionOperations;
import com.applytrack.extraction.application.ExtractionService;
import com.applytrack.extraction.application.ExtractionStore;
import com.applytrack.extraction.application.ExtractionWorker;
import com.applytrack.extraction.application.ExtractionWorkerService;
import com.applytrack.extraction.application.parser.CaptureOcrProvider;
import com.applytrack.extraction.application.parser.DocumentTextParser;
import com.applytrack.extraction.application.parser.UnavailableCaptureOcrProvider;
import com.applytrack.files.application.FileOperations;
import java.time.Clock;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

@Configuration
@EnableScheduling
public class DocumentTextExtractionConfiguration {
    @Bean
    ExtractionOperations extractionOperations(
            ExtractionStore store,
            DocumentTextParser parser,
            Clock clock,
            @Value("${applytrack.extraction.enabled:true}") boolean enabled
    ) {
        return new ExtractionService(store, parser, clock, enabled);
    }

    @Bean
    CaptureExtractionOperations captureExtractionOperations(
            CaptureExtractionStore store,
            CaptureImageProbe images,
            ObjectProvider<CaptureOcrProvider> ocr,
            Clock clock,
            @Value("${applytrack.extraction.enabled:true}") boolean enabled
    ) {
        return new CaptureExtractionService(store, ocr.getIfAvailable(), images, clock, enabled);
    }

    @Bean
    ExtractionWorker extractionWorker(
            ExtractionStore store,
            CaptureExtractionStore captures,
            FileOperations files,
            DocumentTextParser parser,
            CaptureImageProbe images,
            ObjectProvider<CaptureOcrProvider> ocr,
            Clock clock,
            @Value("${applytrack.extraction.enabled:true}") boolean enabled
    ) {
        CaptureOcrProvider provider = ocr.getIfAvailable();
        return new ExtractionWorkerService(
                store,
                captures,
                files,
                parser,
                provider == null ? UnavailableCaptureOcrProvider.INSTANCE : provider,
                images,
                clock,
                enabled
        );
    }

    @Bean(name = "extractionTaskScheduler")
    ThreadPoolTaskScheduler extractionTaskScheduler() {
        ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();
        scheduler.setPoolSize(1);
        scheduler.setThreadNamePrefix("extraction-");
        scheduler.setDaemon(true);
        return scheduler;
    }
}
