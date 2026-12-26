package com.applytrack.lettergeneration.adapter.web;

import com.applytrack.lettergeneration.application.LetterGenerationWorker;
import java.util.concurrent.atomic.AtomicBoolean;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
public class LetterGenerationPoller {
    private final LetterGenerationWorker worker;
    private final boolean pollingEnabled;
    private final AtomicBoolean running = new AtomicBoolean();

    public LetterGenerationPoller(
            LetterGenerationWorker worker,
            @Value("${applytrack.letter-generation.polling-enabled:true}") boolean pollingEnabled
    ) {
        this.worker = worker;
        this.pollingEnabled = pollingEnabled;
    }

    @Scheduled(fixedDelay = 1000, scheduler = "letterGenerationTaskScheduler")
    public void poll() {
        if (!pollingEnabled) {
            return;
        }
        if (!running.compareAndSet(false, true)) {
            return;
        }
        try {
            worker.runOnce();
        } catch (RuntimeException ignored) {
            // Keep scheduling alive without logging source text or raw provider errors.
        } finally {
            running.set(false);
        }
    }
}
