package com.applytrack.lettergeneration.application;

import com.applytrack.lettergeneration.domain.LetterGenerationFailureCodes;
import com.applytrack.lettergeneration.domain.LetterGenerationLimits;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public final class LetterGenerationWorkerService implements LetterGenerationWorker {
    private static final Logger log = LoggerFactory.getLogger(LetterGenerationWorkerService.class);

    private final LetterGenerationStore store;
    private final LetterGenerationProvider provider;
    private final Clock clock;

    public LetterGenerationWorkerService(
            LetterGenerationStore store,
            LetterGenerationProvider provider,
            Clock clock
    ) {
        this.store = Objects.requireNonNull(store, "Letter generation store is required");
        this.provider = Objects.requireNonNull(provider, "Letter generation provider is required");
        this.clock = Objects.requireNonNull(clock, "Clock is required");
    }

    public void runOnce() {
        ClaimedGenerationJob job = null;
        try {
            job = store.claimNext(nowMicros()).orElse(null);
            if (job == null) {
                return;
            }
            process(job);
        } catch (RuntimeException ignored) {
            if (job != null) {
                log.info("letter generation job {} failed with {}", job.id(), LetterGenerationFailureCodes.PROVIDER_ERROR);
            }
        }
    }

    private void process(ClaimedGenerationJob job) {
        if (!provider.available()) {
            fail(job, LetterGenerationFailureCodes.PROVIDER_ERROR);
            return;
        }
        GenerationPrompt prompt = store.loadPrompt(job).orElse(null);
        if (prompt == null) {
            fail(job, LetterGenerationFailureCodes.PROVIDER_ERROR);
            return;
        }
        var dispatched = store.markDispatched(job, nowMicros());
        if (dispatched == LetterGenerationStore.DispatchMark.INELIGIBLE) {
            fail(job, LetterGenerationFailureCodes.PROVIDER_ERROR);
            return;
        }
        if (dispatched != LetterGenerationStore.DispatchMark.DISPATCHED) {
            return;
        }
        GenerationProviderResult result;
        try {
            result = callProvider(prompt);
        } catch (TimeoutException error) {
            unknown(job);
            return;
        } catch (RuntimeException error) {
            fail(job, LetterGenerationFailureCodes.PROVIDER_ERROR);
            return;
        }
        try {
            Set<String> kinds = new HashSet<>();
            prompt.sources().forEach(source -> kinds.add(source.kind()));
            var answers = LetterGenerationOutput.validate(result, prompt.questions(), kinds);
            if (!store.completeSuccess(job, answers, LetterGenerationOutput.SUCCESS_WARNINGS, nowMicros())) {
                unknown(job);
            }
        } catch (LetterGenerationOutput.InvalidOutput error) {
            fail(job, error.code());
        }
    }

    private GenerationProviderResult callProvider(GenerationPrompt prompt) throws TimeoutException {
        ExecutorService executor = Executors.newSingleThreadExecutor(runnable -> {
            Thread thread = new Thread(runnable, "letter-generation-call");
            thread.setDaemon(true);
            return thread;
        });
        Future<GenerationProviderResult> future = executor.submit(
                () -> provider.generate(prompt, LetterGenerationLimits.CALL_BUDGET));
        try {
            return future.get(LetterGenerationLimits.CALL_BUDGET.toMillis(), TimeUnit.MILLISECONDS);
        } catch (TimeoutException error) {
            future.cancel(true);
            throw error;
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            future.cancel(true);
            throw new TimeoutException("letter generation call interrupted");
        } catch (ExecutionException error) {
            Throwable cause = error.getCause();
            if (cause instanceof RuntimeException runtime) {
                throw runtime;
            }
            throw new IllegalStateException("letter generation provider failed");
        } finally {
            executor.shutdownNow();
        }
    }

    private void fail(ClaimedGenerationJob job, String code) {
        try {
            boolean stored = store.completeFailure(job, code, nowMicros());
            if (!stored) {
                unknown(job);
            } else {
                log.info("letter generation job {} failed with {}", job.id(), LetterGenerationFailureCodes.safe(code));
            }
        } catch (RuntimeException ignored) {
            unknown(job);
        }
    }

    private void unknown(ClaimedGenerationJob job) {
        try {
            store.completeUnknown(job, nowMicros());
            log.info("letter generation job {} finished with OUTCOME_UNKNOWN", job.id());
        } catch (RuntimeException ignored) {
            // Leave the durable row unchanged when the acknowledgement cannot be confirmed.
        }
    }

    private OffsetDateTime nowMicros() {
        return OffsetDateTime.ofInstant(clock.instant().truncatedTo(ChronoUnit.MICROS), ZoneOffset.UTC);
    }
}
