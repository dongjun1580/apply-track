package com.applytrack.letters.adapter.web;

import com.applytrack.files.application.ReadyFileQuery;
import com.applytrack.letters.application.LetterOperations;
import com.applytrack.letters.application.LetterService;
import com.applytrack.letters.application.LetterStore;
import java.time.Clock;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class LetterConfiguration {
    @Bean
    LetterOperations letterOperations(LetterStore store, ReadyFileQuery files, Clock clock) {
        return new LetterService(store, files, clock);
    }
}
