package com.applytrack.lettergeneration.application;

public final class LetterGenerationFailure {
    private LetterGenerationFailure() {
    }

    public static class PrivacyReviewRequired extends RuntimeException {}

    public static class Invalid extends RuntimeException {
    }

    public static class ConsentRequired extends RuntimeException {
    }

    public static class MissingApplication extends RuntimeException {
    }

    public static class MissingExtraction extends RuntimeException {
    }

    public static class MissingJob extends RuntimeException {
    }

    public static class RequestConflict extends RuntimeException {
    }

    public static class PolicyChanged extends RuntimeException {
    }

    public static class RevisionConflict extends RuntimeException {
    }

    public static class Closed extends RuntimeException {
    }

    public static class QuestionsNotConfirmed extends RuntimeException {
    }

    public static class SourceRequired extends RuntimeException {
    }

    public static class SourceTextMissing extends RuntimeException {
    }

    public static class InputTooLarge extends RuntimeException {
    }

    public static class InProgress extends RuntimeException {
    }

    public static class RateLimited extends RuntimeException {
    }

    public static class InvalidRetry extends RuntimeException {
    }

    public static class Unavailable extends RuntimeException {
    }

    public static class Stale extends RuntimeException {
    }

    public static class NotSucceeded extends RuntimeException {
    }
}
