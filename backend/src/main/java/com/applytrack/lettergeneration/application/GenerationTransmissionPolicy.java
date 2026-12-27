package com.applytrack.lettergeneration.application;

public record GenerationTransmissionPolicy(String version, String providerName, String modelName,
        boolean requiresReviewedText, int maxChars, String dataPolicyUrl, String notice, boolean freeTierOnly) {
    public static final GenerationTransmissionPolicy GEMINI_FREE = new GenerationTransmissionPolicy(
            "gemini-free-v1", "Google Gemini", "gemini-3.5-flash-lite", true, 60000,
            "https://ai.google.dev/gemini-api/terms",
            "?? ???? ??? ??? ?? ?? ? ?? ??? ??? ? ????. ????? ???????? ???? ???? ?? ?????.", true);
}
