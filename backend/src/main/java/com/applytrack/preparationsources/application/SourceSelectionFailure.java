package com.applytrack.preparationsources.application;

public final class SourceSelectionFailure {
    private SourceSelectionFailure() {
    }

    public static class Invalid extends RuntimeException {
    }

    public static class MissingApplication extends RuntimeException {
    }

    public static class MissingVersion extends RuntimeException {
    }

    public static class RevisionConflict extends RuntimeException {
    }

    public static class Closed extends RuntimeException {
    }
}
