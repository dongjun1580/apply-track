package com.applytrack.lettergeneration.application;

import java.util.List;
import java.util.UUID;

public record GenerationPrompt(
        UUID jobId,
        UUID applicationId,
        String policyVersion,
        String providerName,
        String modelName,
        LetterGenerationPostingView posting,
        List<GenerationPromptSource> sources,
        List<LetterGenerationQuestionView> questions
,
        String reviewedTransmissionText
) {
    public GenerationPrompt(
        UUID jobId,
        UUID applicationId,
        String policyVersion,
        String providerName,
        String modelName,
        LetterGenerationPostingView posting,
        List<GenerationPromptSource> sources,
        List<LetterGenerationQuestionView> questions
    ) {
        this(jobId, applicationId, policyVersion, providerName, modelName, posting, sources, questions, null);
    }

}
