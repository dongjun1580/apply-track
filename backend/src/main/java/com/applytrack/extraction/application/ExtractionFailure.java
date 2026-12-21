package com.applytrack.extraction.application;

public final class ExtractionFailure {
    private ExtractionFailure() {
    }

    public static class Invalid extends RuntimeException {
    }

    public static class MissingVersion extends RuntimeException {
    }

    public static class MissingExtraction extends RuntimeException {
    }

    public static class RequestConflict extends RuntimeException {
    }

    public static class InProgress extends RuntimeException {
    }

    public static class InvalidRetry extends RuntimeException {
    }

    public static class NotReady extends RuntimeException {
    }

    public static class NotSucceeded extends RuntimeException {
    }

    public static class RevisionConflict extends RuntimeException {
    }

    public static class RateLimited extends RuntimeException {
    }

    public static class Unavailable extends RuntimeException {
    }

    public static class LimitExceeded extends RuntimeException {
    }

    public static class MissingApplication extends RuntimeException {
    }

    public static class MissingCapture extends RuntimeException {
    }

    public static class Closed extends RuntimeException {
    }
}
