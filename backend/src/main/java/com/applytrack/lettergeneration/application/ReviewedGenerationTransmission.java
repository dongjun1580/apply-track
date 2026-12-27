package com.applytrack.lettergeneration.application;

public record ReviewedGenerationTransmission(String text, Boolean confirmed) {
    private static final java.util.regex.Pattern PRIVATE_DATA = java.util.regex.Pattern.compile(
            "[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}"
            + "|(?:01[016789]|02|0[3-6][1-5]|070)[- .]?[0-9]{3,4}[- .]?[0-9]{4}"
            + "|\\+82[- .]?(?:0?1[016789]|0?2|0?[3-6][1-5]|0?70)[- .]?[0-9]{3,4}[- .]?[0-9]{4}"
            + "|[0-9]{6}[- ]?[1-4][0-9]{6}"
            + "|(?i:(?:api[_ -]?key|password|secret|token)\\s*[:=]\\s*\\S+)"
            + "|AIza[A-Za-z0-9_-]{20,}|sk-[A-Za-z0-9_-]{20,}|ghp_[A-Za-z0-9]{20,}"
            + "|xox[baprs]-[A-Za-z0-9-]{20,}|-----BEGIN (?:[A-Z]+ )?PRIVATE KEY-----"
            + "|(?i:(?:api|key|token|secret)[_-][A-Za-z0-9_-]{20,})");

    public void requireSafe() {
        if (!Boolean.TRUE.equals(confirmed) || text == null || text.isBlank()
                || text.length() > 60000 || text.indexOf(0) >= 0
                || PRIVATE_DATA.matcher(text == null ? "" : text).find()) {
            throw new LetterGenerationFailure.PrivacyReviewRequired();
        }
    }

}
