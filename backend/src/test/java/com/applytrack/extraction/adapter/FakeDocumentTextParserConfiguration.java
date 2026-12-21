package com.applytrack.extraction.adapter;

import com.applytrack.extraction.application.parser.DocumentTextParser;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

@TestConfiguration
public class FakeDocumentTextParserConfiguration {
    @Bean
    FakeDocumentTextParser fakeDocumentTextParser() {
        return new FakeDocumentTextParser();
    }

    @Bean
    @Primary
    DocumentTextParser documentTextParser(FakeDocumentTextParser fake) {
        return fake;
    }
}
