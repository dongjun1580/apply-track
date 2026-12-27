package com.applytrack.lettergeneration.application;

public record GenerationBillingPolicy(
        String version,
        String providerName,
        String modelName,
        String currency,
        long monthlyLimitMicros,
        long perCallLimitMicros,
        long inputRateMicrosPerMillion,
        long outputRateMicrosPerMillion,
        int maxOutputTokens,
        boolean store,
        boolean trainingOptIn,
        String dataPolicyUrl,
        String retentionNotice
) {
    public static final int MODEL_CONTEXT_TOKENS = 400_000;
    public static final long MAX_USAGE_TOKENS = 1_000_000L;
    public static final GenerationBillingPolicy OPENAI = new GenerationBillingPolicy(
            "openai-letter-v1",
            "OpenAI",
            "gpt-5.4-mini-2026-03-17",
            "USD",
            5_000_000L,
            100_000L,
            750_000L,
            4_500_000L,
            8_000,
            false,
            false,
            "https://developers.openai.com/api/docs/guides/your-data",
            "OpenAI API는 기본적으로 모델 학습에 쓰지 않지만 오남용 모니터링 로그가 최대 30일 남을 수 있고 예외가 있습니다. "
                    + "store:false는 모든 보관을 없애지 않습니다. ChatGPT 구독과 API 요금은 별도이며, "
                    + "여기 표시하는 월 한도와 사용액은 앱이 고정 요금으로 계산·차단하는 값입니다."
    );

    public GenerationBillingPolicy {
        if (blank(version) || blank(providerName) || blank(modelName) || blank(currency)
                || blank(dataPolicyUrl) || blank(retentionNotice)
                || monthlyLimitMicros <= 0 || perCallLimitMicros <= 0
                || inputRateMicrosPerMillion < 0 || outputRateMicrosPerMillion < 0
                || maxOutputTokens <= 0) {
            throw new IllegalArgumentException("Generation billing policy is invalid");
        }
    }

    public long costMicros(long inputTokens, long outputTokens) {
        if (inputTokens < 0 || outputTokens < 0) {
            throw new IllegalArgumentException("Token counts must be non-negative");
        }
        return ceilDiv(Math.multiplyExact(inputTokens, inputRateMicrosPerMillion), 1_000_000L)
                + ceilDiv(Math.multiplyExact(outputTokens, outputRateMicrosPerMillion), 1_000_000L);
    }

    public long reservationMicros(long inputTokensUpperBound) {
        return costMicros(inputTokensUpperBound, maxOutputTokens);
    }

    public boolean exceedsCallBudget(long inputTokensUpperBound) {
        if (inputTokensUpperBound < 0) {
            return true;
        }
        long reservedTokens;
        try {
            reservedTokens = Math.addExact(inputTokensUpperBound, maxOutputTokens);
        } catch (ArithmeticException overflow) {
            return true;
        }
        if (reservedTokens > MODEL_CONTEXT_TOKENS) {
            return true;
        }
        try {
            return reservationMicros(inputTokensUpperBound) > perCallLimitMicros;
        } catch (ArithmeticException overflow) {
            return true;
        }
    }

    private static long ceilDiv(long numerator, long denominator) {
        if (numerator == 0) {
            return 0;
        }
        return Math.addExact(numerator, denominator - 1) / denominator;
    }

    private static boolean blank(String value) {
        return value == null || value.isBlank();
    }
}
