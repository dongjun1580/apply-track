package com.applytrack.progress.application;

public final class ProgressFailure {
    private ProgressFailure() {
    }

    public static class InvalidProgress extends RuntimeException {
    }

    public static class InvalidStage extends RuntimeException {
    }

    public static class MissingApplication extends RuntimeException {
    }

    public static class MissingStage extends RuntimeException {
    }

    public static class RequestConflict extends RuntimeException {
    }

    public static class RevisionConflict extends RuntimeException {
    }

    public static class NotSubmitted extends RuntimeException {
    }
}
