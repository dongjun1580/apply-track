package com.applytrack.lettergeneration.adapter.web;

import com.applytrack.files.application.ReadyFileQuery;
import com.applytrack.lettergeneration.adapter.openai.OpenAiLetterGenerationProvider;
import com.applytrack.lettergeneration.application.GenerationBudgetOperations;
import com.applytrack.lettergeneration.application.GenerationBudgetService;
import com.applytrack.lettergeneration.application.GenerationBudgetStore;
import com.applytrack.lettergeneration.application.LetterGenerationOperations;
import com.applytrack.lettergeneration.application.LetterGenerationProvider;
import com.applytrack.lettergeneration.application.LetterGenerationService;
import com.applytrack.lettergeneration.application.LetterGenerationStore;
import com.applytrack.lettergeneration.application.LetterGenerationWorker;
import com.applytrack.lettergeneration.application.LetterGenerationWorkerService;
import com.applytrack.lettergeneration.adapter.UnavailableLetterGenerationProvider;
import com.applytrack.letters.application.LetterOperations;
import java.time.Clock;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnMissingBean;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.concurrent.ThreadPoolTaskScheduler;

@Configuration
@EnableScheduling
public class LetterGenerationConfiguration {
    @Bean
    @ConditionalOnMissingBean(LetterGenerationProvider.class)
    OpenAiLetterGenerationProvider letterGenerationProvider(
            @Value("${OPENAI_LETTER_GENERATION_ENABLED:false}") boolean enabled,
            @Value("${OPENAI_API_KEY:}") String key,
            GenerationBudgetOperations budget
    ) {
        return new OpenAiLetterGenerationProvider(enabled, key, budget);
    }

    @Bean
    GenerationBudgetOperations generationBudgetOperations(GenerationBudgetStore store, Clock clock) {
        return new GenerationBudgetService(store, clock);
    }

    @Bean
    LetterGenerationOperations letterGenerationOperations(
            LetterGenerationStore store,
            ObjectProvider<LetterGenerationProvider> provider,
            ReadyFileQuery files,
            LetterOperations letters,
            Clock clock,
            GenerationBudgetOperations budget
    ) {
        LetterGenerationProvider resolved = provider.getIfAvailable();
        return new LetterGenerationService(
                store,
                resolved == null ? UnavailableLetterGenerationProvider.INSTANCE : resolved,
                files,
                letters,
                clock,
                budget
        );
    }

    @Bean
    LetterGenerationWorker letterGenerationWorker(
            LetterGenerationStore store,
            ObjectProvider<LetterGenerationProvider> provider,
            Clock clock
    ) {
        LetterGenerationProvider resolved = provider.getIfAvailable();
        return new LetterGenerationWorkerService(
                store,
                resolved == null ? UnavailableLetterGenerationProvider.INSTANCE : resolved,
                clock
        );
    }

    @Bean(name = "letterGenerationTaskScheduler")
    ThreadPoolTaskScheduler letterGenerationTaskScheduler() {
        ThreadPoolTaskScheduler scheduler = new ThreadPoolTaskScheduler();
        scheduler.setPoolSize(1);
        scheduler.setThreadNamePrefix("letter-generation-");
        scheduler.setDaemon(true);
        return scheduler;
    }
}
