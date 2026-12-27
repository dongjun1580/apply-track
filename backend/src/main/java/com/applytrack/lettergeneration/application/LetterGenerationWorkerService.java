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
import java.util.concurrent.atomic.AtomicBoolean;
import java.time.Duration;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

public final class LetterGenerationWorkerService implements LetterGenerationWorker {
    private static final Logger log = LoggerFactory.getLogger(LetterGenerationWorkerService.class);

    private final LetterGenerationStore store;
    private final LetterGenerationProvider provider;
    private final Clock clock;
    private final Duration callBudget;
    private final AtomicBoolean invocationActive = new AtomicBoolean();

    public LetterGenerationWorkerService(
            LetterGenerationStore store,
            LetterGenerationProvider provider,
            Clock clock
    ) {
        this(store, provider, clock, LetterGenerationLimits.CALL_BUDGET);
    }

    LetterGenerationWorkerService(LetterGenerationStore store, LetterGenerationProvider provider,
            Clock clock, Duration callBudget) {
        this.store = Objects.requireNonNull(store, "Letter generation store is required");
        this.provider = Objects.requireNonNull(provider, "Letter generation provider is required");
        this.clock = Objects.requireNonNull(clock, "Clock is required");
        this.callBudget = Objects.requireNonNull(callBudget);
        if (callBudget.isNegative() || callBudget.isZero()) {
            throw new IllegalArgumentException("Positive call budget required");
        }
    }

    public void runOnce() {
        if (!invocationActive.compareAndSet(false, true)) {
            return;
        }
        AtomicBoolean submitted = new AtomicBoolean();
        ClaimedGenerationJob job = null;
        try {
            job = store.claimNext(nowMicros()).orElse(null);
            if (job == null) {
                return;
            }
            process(job, submitted);
        } catch (RuntimeException ignored) {
            if (job != null) {
                log.info("letter generation job {} failed with {}", job.id(), LetterGenerationFailureCodes.PROVIDER_ERROR);
            }
        } finally {
            if (!submitted.get()) {
                invocationActive.set(false);
            }
        }
    }

    private void process(ClaimedGenerationJob job, AtomicBoolean submitted) {
        if (!provider.available()) {
            fail(job, LetterGenerationFailureCodes.PROVIDER_ERROR);
            return;
        }
        GenerationPrompt prompt = store.loadPrompt(job).orElse(null);
        if (prompt == null) {
            fail(job, LetterGenerationFailureCodes.PROVIDER_ERROR);
            return;
        }
        if (!Objects.equals(prompt.providerName(), provider.providerName())
                || !Objects.equals(prompt.modelName(), provider.modelName())
                || !Objects.equals(prompt.policyVersion(), provider.policyVersion())) {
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
            result = callProvider(prompt, submitted);
        } catch (TimeoutException error) {
            unknown(job);
            return;
        } catch (GenerationProviderFailure error) {
            if (error.outcomeKnown()) {
                fail(job, error.code());
            } else {
                unknown(job);
            }
            return;
        } catch (GenerationProviderFailure error) {
            if (error.outcomeKnown()) {
                fail(job, error.code());
            } else {
                unknown(job);
            }
            return;
        } catch (RuntimeException error) {
            unknown(job);
            return;
        }
        try {
            Set<String> kinds = new HashSet<>();
            kinds.add("POSTING");
            kinds.add("QUESTION");
            prompt.sources().forEach(source -> kinds.add(source.kind()));
            var answers = LetterGenerationOutput.validate(result, prompt.questions(), kinds);
            if (!store.completeSuccess(job, answers, LetterGenerationOutput.SUCCESS_WARNINGS, nowMicros())) {
                unknown(job);
            }
        } catch (LetterGenerationOutput.InvalidOutput error) {
            fail(job, error.code());
        }
    }

    private GenerationProviderResult callProvider(GenerationPrompt prompt, AtomicBoolean submitted) throws TimeoutException {
        ExecutorService executor = Executors.newSingleThreadExecutor(runnable -> {
            Thread thread = new Thread(runnable, "letter-generation-call");
            thread.setDaemon(true);
            return thread;
        });
        try {
            Future<GenerationProviderResult> future = executor.submit(() -> {
                try {
                    return provider.generate(prompt, callBudget);
                } finally {
                    // Future cancellation is not proof that an external invocation has terminated.
                    invocationActive.set(false);
                }
            });
            submitted.set(true);
            return future.get(callBudget.toNanos(), TimeUnit.NANOSECONDS);
        } catch (TimeoutException error) {
            throw error;
        } catch (InterruptedException error) {
            Thread.currentThread().interrupt();
            throw new TimeoutException("letter generation call interrupted");
        } catch (ExecutionException error) {
            Throwable cause = error.getCause();
            if (cause instanceof GenerationProviderFailure failure) {
                throw failure;
            }
            if (cause instanceof RuntimeException runtime) {
                throw runtime;
            }
            throw new IllegalStateException("letter generation provider failed");
        } finally {
            // Allow the actual callable to finish; no new invocation is admitted meanwhile.
            executor.shutdown();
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
            if (store.completeUnknown(job, nowMicros())) {
                log.info("letter generation job {} finished with OUTCOME_UNKNOWN", job.id());
            }
        } catch (RuntimeException ignored) {
            // Leave the durable row unchanged when the acknowledgement cannot be confirmed.
        }
    }

    private OffsetDateTime nowMicros() {
        return OffsetDateTime.ofInstant(clock.instant().truncatedTo(ChronoUnit.MICROS), ZoneOffset.UTC);
    }
}
