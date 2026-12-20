package com.applytrack.files.adapter.web;

import com.applytrack.files.adapter.persistence.JdbcFileStore;
import com.applytrack.files.adapter.storage.LocalFileStorage;
import com.applytrack.files.application.FileService;
import com.applytrack.files.application.FileStorage;
import com.applytrack.files.application.FileStore;
import java.nio.file.Path;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.PlatformTransactionManager;

@Configuration
public class FileConfiguration {
    @Bean
    FileStorage fileStorage(
            @Value("${applytrack.files.root:${FILE_STORAGE_ROOT:/var/lib/apply-track/files}}") String root
    ) {
        return new LocalFileStorage(Path.of(root));
    }

    @Bean
    FileStore fileStore(JdbcTemplate jdbc, PlatformTransactionManager manager) {
        return new JdbcFileStore(jdbc, manager);
    }

    @Bean
    FileService fileService(FileStore store, FileStorage storage) {
        return new FileService(store, storage);
    }

}
