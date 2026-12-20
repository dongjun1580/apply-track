package com.applytrack.preparation.application;

public final class PreparationFailure {
    private PreparationFailure() {
    }

    public static class Invalid extends RuntimeException {
    }

    public static class MissingApplication extends RuntimeException {
    }

    public static class MissingCapture extends RuntimeException {
    }

    public static class RequestConflict extends RuntimeException {
    }

    public static class RevisionConflict extends RuntimeException {
    }

    public static class Closed extends RuntimeException {
    }

    public static class CaptureLimitReached extends RuntimeException {
    }

    public static class CaptureExists extends RuntimeException {
    }
}
