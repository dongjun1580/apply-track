package com.applytrack.lettergeneration.application;

import com.applytrack.lettergeneration.domain.LetterGenerationFailureCodes;

import com.applytrack.lettergeneration.application.GenerationProviderAnswer;
import com.applytrack.lettergeneration.application.GenerationProviderResult;
import com.applytrack.lettergeneration.application.LetterGenerationAnswerView;
import com.applytrack.lettergeneration.application.LetterGenerationQuestionView;
import com.applytrack.letters.domain.LetterAnswerText;
import com.applytrack.letters.domain.LetterCharacterCount;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

public final class LetterGenerationOutput {
    public static final List<String> SUCCESS_WARNINGS = List.of(
            "SOURCE_COMPLETENESS_UNVERIFIED", "FACTUALITY_UNVERIFIED");
    private LetterGenerationOutput() {
    }

    public static List<LetterGenerationAnswerView> validate(
            GenerationProviderResult result,
            List<LetterGenerationQuestionView> questions,
            Set<String> allowedSourceKinds
    ) {
        if (result == null || result.answers() == null || questions == null) {
            throw new InvalidOutput(LetterGenerationFailureCodes.OUTPUT_INVALID);
        }
        if (result.answers().size() != questions.size()) {
            throw new InvalidOutput(LetterGenerationFailureCodes.OUTPUT_INVALID);
        }
        Map<UUID, GenerationProviderAnswer> byId = new LinkedHashMap<>();
        for (GenerationProviderAnswer answer : result.answers()) {
            if (answer == null || answer.questionId() == null || byId.put(answer.questionId(), answer) != null) {
                throw new InvalidOutput(LetterGenerationFailureCodes.OUTPUT_INVALID);
            }
        }
        Set<UUID> expected = new HashSet<>();
        for (LetterGenerationQuestionView question : questions) {
            expected.add(question.questionId());
        }
        if (!expected.equals(byId.keySet())) {
            throw new InvalidOutput(LetterGenerationFailureCodes.OUTPUT_INVALID);
        }
        List<LetterGenerationAnswerView> ordered = new ArrayList<>();
        for (LetterGenerationQuestionView question : questions) {
            GenerationProviderAnswer answer = byId.get(question.questionId());
            String text;
            try {
                text = LetterAnswerText.normalize(answer.text());
            } catch (IllegalArgumentException error) {
                throw new InvalidOutput(answer.text() != null && answer.text().length() > 20000
                        ? LetterGenerationFailureCodes.OUTPUT_LIMIT_EXCEEDED
                        : LetterGenerationFailureCodes.OUTPUT_INVALID);
            }
            if (LetterCharacterCount.isBlank(text)) {
                throw new InvalidOutput(LetterGenerationFailureCodes.OUTPUT_INVALID);
            }
            if (LetterCharacterCount.exceedsKnownCharacterLimit(
                    text, question.limitValue(), question.limitUnit(), question.spacePolicy())) {
                throw new InvalidOutput(LetterGenerationFailureCodes.LIMIT_EXCEEDED);
            }
            List<String> kinds = normalizeKinds(answer.usedSourceKinds(), allowedSourceKinds);
            ordered.add(new LetterGenerationAnswerView(
                    question.questionId(),
                    question.position(),
                    question.prompt(),
                    question.limitValue(),
                    question.limitUnit(),
                    question.spacePolicy(),
                    text,
                    kinds
            ));
        }
        return List.copyOf(ordered);
    }

    private static List<String> normalizeKinds(List<String> kinds, Set<String> allowed) {
        if (kinds == null) {
            throw new InvalidOutput(LetterGenerationFailureCodes.OUTPUT_INVALID);
        }
        Set<String> seen = new HashSet<>();
        List<String> ordered = new ArrayList<>();
        for (String kind : kinds) {
            if (kind == null || !allowed.contains(kind) || !seen.add(kind)) {
                throw new InvalidOutput(LetterGenerationFailureCodes.OUTPUT_INVALID);
            }
            ordered.add(kind);
        }
        return List.copyOf(ordered);
    }

    public static final class InvalidOutput extends RuntimeException {
        private final String code;

        public InvalidOutput(String code) {
            this.code = LetterGenerationFailureCodes.safe(code);
        }

        public String code() {
            return code;
        }
    }
}
