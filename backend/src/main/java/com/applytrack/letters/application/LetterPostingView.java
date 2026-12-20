package com.applytrack.letters.application;

public record LetterPostingView(
        String companyName,
        String postingTitle,
        String sourceUrl,
        String jobDescription,
        String qualifications
) {
}
