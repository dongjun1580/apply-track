package com.applytrack.lettergeneration.adapter;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;

@TestConfiguration
public class FakeLetterGenerationProviderConfiguration {
    @Bean
    FakeLetterGenerationProvider fakeLetterGenerationProvider() {
        return new FakeLetterGenerationProvider();
    }
}
