package com.applytrack.extraction.adapter.web;

import com.applytrack.extraction.application.ExtractionWorker;
import java.util.concurrent.atomic.AtomicBoolean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class ExtractionPoller {
    private final ExtractionWorker worker;
    private final boolean enabled;
    private final boolean pollingEnabled;
    private final AtomicBoolean running = new AtomicBoolean();

    public ExtractionPoller(
            ExtractionWorker worker,
            @Value("${applytrack.extraction.enabled:true}") boolean enabled,
            @Value("${applytrack.extraction.polling-enabled:true}") boolean pollingEnabled
    ) {
        this.worker = worker;
        this.enabled = enabled;
        this.pollingEnabled = pollingEnabled;
    }

    @Scheduled(fixedDelay = 1000, scheduler = "extractionTaskScheduler")
    public void poll() {
        if (!enabled || !pollingEnabled) {
            return;
        }
        if (!running.compareAndSet(false, true)) {
            return;
        }
        try {
            worker.runOnce();
        } catch (RuntimeException ignored) {
            // Keep scheduling alive without logging source text or raw parser errors.
        } finally {
            running.set(false);
        }
    }
}
