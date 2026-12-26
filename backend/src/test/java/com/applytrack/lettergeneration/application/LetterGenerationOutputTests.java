package com.applytrack.lettergeneration.application;

import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import static org.assertj.core.api.Assertions.*;

class LetterGenerationOutputTests {
    private final UUID first = UUID.randomUUID();
    private final UUID second = UUID.randomUUID();
    private final Set<String> sources = Set.of("RESUME", "COVER_LETTER", "POSTING", "QUESTION");
    private LetterGenerationQuestionView question(UUID id, int position, Integer limit, String unit, String spaces) {
        return new LetterGenerationQuestionView(id, position, "Synthetic", limit, unit, spaces);
    }
    private GenerationProviderAnswer answer(UUID id, String text) {
        return new GenerationProviderAnswer(id, text, List.of("POSTING", "QUESTION"));
    }
    private List<LetterGenerationQuestionView> questions() {
        return List.of(question(first, 1, null, "UNKNOWN", "UNKNOWN"), question(second, 2, null, "UNKNOWN", "UNKNOWN"));
    }
    @Test void ordersBySnapshotAndNormalizesNewlines() {
        var result = LetterGenerationOutput.validate(new GenerationProviderResult(List.of(
                answer(second, "Second"), answer(first, "First\r\nline\rmore"))), questions(), sources);
        assertThat(result).extracting(LetterGenerationAnswerView::questionId).containsExactly(first, second);
        assertThat(result.getFirst().text()).isEqualTo("First\nline\nmore");
        assertThat(result.getFirst().usedSourceKinds()).containsExactly("POSTING", "QUESTION");
    }
    @Test void rejectsMissingDuplicateAndForeignQuestionIdentities() {
        for (var answers : List.of(List.of(answer(first, "a")),
                List.of(answer(first, "a"), answer(first, "b")),
                List.of(answer(first, "a"), answer(UUID.randomUUID(), "b")))) {
            assertThatThrownBy(() -> LetterGenerationOutput.validate(new GenerationProviderResult(answers), questions(), sources))
                    .isInstanceOf(LetterGenerationOutput.InvalidOutput.class);
        }
    }
    @Test void rejectsBlankControlsUnknownAndDuplicateSourceKinds() {
        for (var answer : List.of(answer(first, " \u00a0\u3000"), answer(first, "x\u0001"),
                new GenerationProviderAnswer(first, "ok", List.of("MAIL")),
                new GenerationProviderAnswer(first, "ok", List.of("RESUME", "RESUME")))) {
            assertThatThrownBy(() -> LetterGenerationOutput.validate(new GenerationProviderResult(List.of(answer)),
                    List.of(questions().getFirst()), sources)).isInstanceOf(LetterGenerationOutput.InvalidOutput.class);
        }
    }
    @Test void enforcesCodePointLimitsWithoutInferringByteOrUnknownLimits() {
        var result = new GenerationProviderResult(List.of(answer(first, "😀 가")));
        assertThat(LetterGenerationOutput.validate(result,
                List.of(question(first, 1, 2, "CHARACTERS", "EXCLUDED")), sources)).hasSize(1);
        assertThatThrownBy(() -> LetterGenerationOutput.validate(result,
                List.of(question(first, 1, 2, "CHARACTERS", "INCLUDED")), sources))
                .isInstanceOf(LetterGenerationOutput.InvalidOutput.class);
        assertThat(LetterGenerationOutput.validate(result,
                List.of(question(first, 1, 1, "BYTES", "INCLUDED")), sources)).hasSize(1);
        assertThat(LetterGenerationOutput.validate(result,
                List.of(question(first, 1, 1, "CHARACTERS", "UNKNOWN")), sources)).hasSize(1);
    }
    @Test void rejectsOversizedTextWithoutTruncatingIt() {
        assertThatThrownBy(() -> LetterGenerationOutput.validate(
                new GenerationProviderResult(List.of(answer(first, "a".repeat(20001)))),
                List.of(questions().getFirst()), sources)).isInstanceOf(LetterGenerationOutput.InvalidOutput.class);
    }
}
