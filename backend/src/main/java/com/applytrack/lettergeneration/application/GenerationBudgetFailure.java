package com.applytrack.lettergeneration.application;

public final class GenerationBudgetFailure {
    private GenerationBudgetFailure() {
    }

    public static class LimitExceeded extends RuntimeException {
    }

    public static class Exhausted extends RuntimeException {
    }

    public static class AlreadyReserved extends RuntimeException {
    }

    public static class Unavailable extends RuntimeException {
    }
}
