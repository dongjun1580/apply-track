package com.applytrack.extraction.adapter;

import com.applytrack.extraction.application.parser.CaptureOcrProvider;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

@TestConfiguration
public class FakeCaptureOcrProviderConfiguration {
    @Bean
    FakeCaptureOcrProvider fakeCaptureOcrProvider() {
        return new FakeCaptureOcrProvider();
    }

    @Bean
    @Primary
    CaptureOcrProvider captureOcrProvider(FakeCaptureOcrProvider fake) {
        return fake;
    }
}
