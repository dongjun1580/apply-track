package com.applytrack.lettergeneration.domain;

public final class LetterGenerationExpectedTarget {
    public static final int MAX_NAME_LENGTH = 64;

    private LetterGenerationExpectedTarget() {
    }

    public static boolean absent(String expectedProviderName, String expectedModelName) {
        return expectedProviderName == null && expectedModelName == null;
    }

    public static boolean pairedPresent(String expectedProviderName, String expectedModelName) {
        return expectedProviderName != null && expectedModelName != null;
    }

    public static boolean validName(String name) {
        if (name == null || name.isEmpty() || name.length() > MAX_NAME_LENGTH || !name.equals(name.trim())) {
            return false;
        }
        for (int index = 0; index < name.length(); index++) {
            if (Character.isISOControl(name.charAt(index))) {
                return false;
            }
        }
        return true;
    }

    public static boolean validOrAbsent(String expectedProviderName, String expectedModelName) {
        if (absent(expectedProviderName, expectedModelName)) {
            return true;
        }
        return pairedPresent(expectedProviderName, expectedModelName)
                && validName(expectedProviderName)
                && validName(expectedModelName);
    }
}
