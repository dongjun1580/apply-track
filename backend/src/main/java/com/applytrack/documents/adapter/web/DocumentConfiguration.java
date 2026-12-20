package com.applytrack.documents.adapter.web;

import com.applytrack.documents.application.DocumentOperations;
import com.applytrack.documents.application.DocumentService;
import com.applytrack.documents.application.DocumentStore;
import com.applytrack.files.application.ReadyFileQuery;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration
public class DocumentConfiguration {
    @Bean
    DocumentOperations documentOperations(DocumentStore store, ReadyFileQuery files) {
        return new DocumentService(store, files);
    }
}
