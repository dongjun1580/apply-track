package com.applytrack.lettergeneration.application;

public record LetterGenerationPostingView(
        String companyName,
        String postingTitle,
        String sourceUrl,
        String jobDescription,
        String qualifications
) {
}
