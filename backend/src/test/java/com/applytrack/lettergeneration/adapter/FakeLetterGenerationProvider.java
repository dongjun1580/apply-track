package com.applytrack.lettergeneration.adapter;

import com.applytrack.lettergeneration.application.GenerationPrompt;
import com.applytrack.lettergeneration.application.GenerationProviderAnswer;
import com.applytrack.lettergeneration.application.GenerationProviderResult;
import com.applytrack.lettergeneration.application.LetterGenerationProvider;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;

public final class FakeLetterGenerationProvider implements LetterGenerationProvider {
    private volatile GenerationPrompt lastPrompt;

    public GenerationPrompt lastPrompt() { return lastPrompt; }

    private volatile boolean available = true;
    private volatile boolean fail;
    private volatile boolean invalid;
    private final AtomicInteger calls = new AtomicInteger();

    public void reset() {
        lastPrompt = null;
        available = true;
        fail = false;
        invalid = false;
        calls.set(0);
    }

    public void unavailable() {
        available = false;
    }

    public void fail() {
        fail = true;
    }

    public void invalidOutput() {
        invalid = true;
    }

    public int calls() {
        return calls.get();
    }

    public boolean available() {
        return available;
    }

    public String providerName() {
        return "fake-provider";
    }

    public String modelName() {
        return "fake-model";
    }

    public GenerationProviderResult generate(GenerationPrompt prompt, Duration budget) {
        lastPrompt = prompt;
        calls.incrementAndGet();
        if (fail) {
            throw new IllegalStateException("provider failed");
        }
        if (invalid) {
            return new GenerationProviderResult(List.of());
        }
        List<String> kinds = prompt.reviewedTransmissionText() == null
                ? prompt.sources().stream().map(source -> source.kind()).toList() : List.of("RESUME");
        return new GenerationProviderResult(prompt.questions().stream()
                .map(question -> new GenerationProviderAnswer(
                        question.questionId(),
                        "생성 답 " + question.position(),
                        kinds
                ))
                .toList());
    }
}
