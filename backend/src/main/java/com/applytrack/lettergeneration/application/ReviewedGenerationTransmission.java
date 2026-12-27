package com.applytrack.lettergeneration.application;

public record ReviewedGenerationTransmission(String text, Boolean confirmed) {
    public void requireSafe() {
        if (!Boolean.TRUE.equals(confirmed) || text == null || text.isBlank()
                || text.length() > 60000 || text.indexOf(0) >= 0
                || java.util.regex.Pattern.compile("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}|(?:01[016789]|02|0[3-6][1-5])[- .]?[0-9]{3,4}[- .]?[0-9]{4}|[0-9]{6}[- ]?[1-4][0-9]{6}|(?i)(?:api[_ -]?key|password|secret|token)\\s*[:=]\\s*\\S+").matcher(text == null ? "" : text).find()) {
            throw new LetterGenerationFailure.PrivacyReviewRequired();
        }
    }

}
