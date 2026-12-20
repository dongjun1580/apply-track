package com.applytrack.letters.application;

public final class LetterFailure {
    private LetterFailure() {
    }

    public static class Invalid extends RuntimeException {
    }

    public static class MissingApplication extends RuntimeException {
    }

    public static class MissingLetter extends RuntimeException {
    }

    public static class RequestConflict extends RuntimeException {
    }

    public static class RevisionConflict extends RuntimeException {
    }

    public static class Closed extends RuntimeException {
    }

    public static class QuestionsNotConfirmed extends RuntimeException {
    }

    public static class Confirmed extends RuntimeException {
    }

    public static class NotConfirmed extends RuntimeException {
    }

    public static class AnswerLimitExceeded extends RuntimeException {
    }
}
