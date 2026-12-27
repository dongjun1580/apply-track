package com.applytrack.lettergeneration.application;

public record GenerationTransmissionPolicy(String version, String providerName, String modelName,
        boolean requiresReviewedText, int maxChars, String dataPolicyUrl, String notice, boolean freeTierOnly) {
    public static final GenerationTransmissionPolicy GEMINI_FREE = new GenerationTransmissionPolicy(
            "gemini-free-v1", "Google Gemini", "gemini-3.5-flash-lite", true, 60000,
            "https://ai.google.dev/gemini-api/terms",
            "무료 Gemini는 입력과 응답을 제품 개선에 사용하고 사람이 검토할 수 있습니다. 개인정보·민감정보·기밀정보를 제거하고 전송할 글 전체를 직접 확인해 주세요.", true);
}
