package com.applytrack.lettergeneration.application;

import java.lang.reflect.Proxy;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class LetterGenerationWorkerTests {
    private final UUID question = UUID.randomUUID();
    private final ClaimedGenerationJob job = new ClaimedGenerationJob(UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), UUID.randomUUID(), 1);
    private final AtomicInteger claims = new AtomicInteger();
    private final AtomicInteger successes = new AtomicInteger();
    private final AtomicInteger failures = new AtomicInteger();
    private final AtomicInteger unknowns = new AtomicInteger();
    private final AtomicInteger calls = new AtomicInteger();
    private final AtomicInteger dispatches = new AtomicInteger();

    private String reviewedText;

    private LetterGenerationStore store(LetterGenerationStore.DispatchMark dispatch) {
        return (LetterGenerationStore) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{LetterGenerationStore.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "claimNext" -> { claims.incrementAndGet(); yield Optional.of(job); }
                    case "loadPrompt" -> Optional.of(new GenerationPrompt(job.id(), job.applicationId(), "letter-generation-v1", "test-only", "synthetic", null,
                            List.of(), List.of(new LetterGenerationQuestionView(question, 1, "Synthetic", null, "UNKNOWN", "UNKNOWN")), reviewedText));
                    case "markDispatched" -> { dispatches.incrementAndGet(); yield dispatch; }
                    case "completeSuccess" -> { successes.incrementAndGet(); yield true; }
                    case "completeFailure" -> { failures.incrementAndGet(); yield true; }
                    case "completeUnknown" -> { unknowns.incrementAndGet(); yield true; }
                    default -> throw new UnsupportedOperationException(method.getName());
                });
    }
    private LetterGenerationProvider provider(java.util.function.Supplier<GenerationProviderResult> operation) {
        return new LetterGenerationProvider() {
            public boolean available() { return true; }
            public String providerName() { return "test-only"; }
            public String modelName() { return "synthetic"; }
            public GenerationProviderResult generate(GenerationPrompt prompt, Duration budget) {
                calls.incrementAndGet(); return operation.get();
            }
        };
    }
    private GenerationProviderResult valid() {
        return new GenerationProviderResult(List.of(new GenerationProviderAnswer(question, "Synthetic answer", List.of("POSTING", "QUESTION"))));
    }
    @Test void reviewedCandidateAcceptsResumeAttributionWithoutOriginalSources() {
        reviewedText = "Synthetic reviewed text";
        new LetterGenerationWorkerService(store(LetterGenerationStore.DispatchMark.DISPATCHED),
                provider(() -> new GenerationProviderResult(List.of(new GenerationProviderAnswer(
                        question, "Synthetic answer", List.of("RESUME"))))), Clock.systemUTC()).runOnce();
        assertThat(successes).hasValue(1);
        assertThat(failures).hasValue(0);
    }
    @Test void dispatchedProviderExceptionIsUnknownAndNeverOrdinaryFailure() {
        var worker = new LetterGenerationWorkerService(store(LetterGenerationStore.DispatchMark.DISPATCHED),
                provider(() -> { throw new IllegalStateException("private diagnostics"); }), Clock.systemUTC());
        worker.runOnce();
        assertThat(calls).hasValue(1);
        assertThat(unknowns).hasValue(1);
        assertThat(failures).hasValue(0);
        assertThat(successes).hasValue(0);
    }
    @Test void lostOrIneligibleDispatchNeverCallsProvider() {
        for (var mark : List.of(LetterGenerationStore.DispatchMark.LOST, LetterGenerationStore.DispatchMark.INELIGIBLE)) {
            new LetterGenerationWorkerService(store(mark), provider(this::valid), Clock.systemUTC()).runOnce();
        }
        assertThat(calls).hasValue(0);
        assertThat(failures).hasValue(1);
    }
    @Test void successfulCandidateAcceptsPostingAndQuestionAttribution() {
        new LetterGenerationWorkerService(store(LetterGenerationStore.DispatchMark.DISPATCHED), provider(this::valid), Clock.systemUTC()).runOnce();
        assertThat(successes).hasValue(1);
        assertThat(failures).hasValue(0);
    }
    @Test void providerOrModelChangeFailsBeforeDispatchOrTransmission() {
        for (boolean changedProvider : List.of(true, false)) {
            var changed = new LetterGenerationProvider() {
                public boolean available() { return true; }
                public String providerName() { return changedProvider ? "different-provider" : "test-only"; }
                public String modelName() { return changedProvider ? "synthetic" : "different-model"; }
                public GenerationProviderResult generate(GenerationPrompt prompt, Duration budget) {
                    calls.incrementAndGet(); return valid();
                }
            };
            new LetterGenerationWorkerService(store(LetterGenerationStore.DispatchMark.DISPATCHED), changed, Clock.systemUTC()).runOnce();
        }
        assertThat(calls).hasValue(0);
        assertThat(failures).hasValue(2);
        assertThat(dispatches).hasValue(0);
        assertThat(successes).hasValue(0);
        assertThat(unknowns).hasValue(0);
    }
    @Test void timeoutRetainsCapacityUntilActualCallableTerminates() throws Exception {
        CountDownLatch entered = new CountDownLatch(1);
        CountDownLatch release = new CountDownLatch(1);
        CountDownLatch ended = new CountDownLatch(1);
        var worker = new LetterGenerationWorkerService(store(LetterGenerationStore.DispatchMark.DISPATCHED), provider(() -> {
            entered.countDown();
            try { release.await(); return valid(); }
            catch (InterruptedException e) { throw new IllegalStateException(e); }
            finally { ended.countDown(); }
        }), Clock.systemUTC(), Duration.ofMillis(100));
        try {
            worker.runOnce();
            assertThat(entered.await(1, TimeUnit.SECONDS)).isTrue();
            assertThat(unknowns).hasValue(1);
            worker.runOnce();
            assertThat(calls).hasValue(1);
            assertThat(claims).hasValue(1);
            assertThat(successes).hasValue(0);
        } finally {
            release.countDown();
            assertThat(ended.await(2, TimeUnit.SECONDS)).isTrue();
        }
    }
}
