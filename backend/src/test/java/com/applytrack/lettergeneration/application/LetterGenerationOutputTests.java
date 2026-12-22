package com.applytrack.lettergeneration.application;

import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LetterGenerationOutputTests {
    @Test
    void ordersAnswersBySnapshotAndRejectsUnknownSourceKinds() {
        UUID first = UUID.randomUUID();
        UUID second = UUID.randomUUID();
        var questions = List.of(
                new LetterGenerationQuestionView(first, 1, "첫", 10, "CHARACTERS", "INCLUDED"),
                new LetterGenerationQuestionView(second, 2, "둘", null, "UNKNOWN", "UNKNOWN")
        );
        var result = new GenerationProviderResult(List.of(
                new GenerationProviderAnswer(second, "둘째 답", List.of("COVER_LETTER")),
                new GenerationProviderAnswer(first, "첫 답", List.of("RESUME"))
        ));

        var ordered = LetterGenerationOutput.validate(result, questions, Set.of("RESUME", "COVER_LETTER"));
        assertThat(ordered).extracting(LetterGenerationAnswerView::questionId).containsExactly(first, second);
        assertThat(LetterGenerationOutput.SUCCESS_WARNINGS)
                .containsExactly("SOURCE_COMPLETENESS_UNVERIFIED", "FACTUALITY_UNVERIFIED");

        assertThatThrownBy(() -> LetterGenerationOutput.validate(
                new GenerationProviderResult(List.of(
                        new GenerationProviderAnswer(first, "첫 답", List.of("PORTFOLIO")),
                        new GenerationProviderAnswer(second, "둘째 답", List.of("RESUME"))
                )),
                questions,
                Set.of("RESUME", "COVER_LETTER")
        )).isInstanceOf(LetterGenerationOutput.InvalidOutput.class);
    }

    @Test
    void rejectsKnownCharacterLimitOverflow() {
        UUID questionId = UUID.randomUUID();
        var questions = List.of(
                new LetterGenerationQuestionView(questionId, 1, "문항", 2, "CHARACTERS", "INCLUDED")
        );
        assertThatThrownBy(() -> LetterGenerationOutput.validate(
                new GenerationProviderResult(List.of(
                        new GenerationProviderAnswer(questionId, "가가가", List.of("RESUME"))
                )),
                questions,
                Set.of("RESUME")
        )).isInstanceOf(LetterGenerationOutput.InvalidOutput.class)
                .extracting(error -> ((LetterGenerationOutput.InvalidOutput) error).code())
                .isEqualTo("LIMIT_EXCEEDED");
    }
}
