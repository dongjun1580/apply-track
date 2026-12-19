package com.applytrack.jobextraction.adapter;

import com.applytrack.jobextraction.application.ExtractPosting;
import com.applytrack.jobextraction.application.ExtractionService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.beans.factory.annotation.Value;

@Configuration
public class ExtractionConfiguration {
    @Bean
    SaraminClient saraminClient(@Value("${applytrack.saramin.access-key:${SARAMIN_ACCESS_KEY:}}") String key) {
        return new SaraminClient(key);
    }

    @Bean
    ExtractPosting extractPosting(SaraminClient client) {
        return new ExtractionService(client);
    }
}
