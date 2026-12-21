package com.applytrack.planning.application;

public final class PlanningFailure {
    private PlanningFailure() {
    }

    public static class InvalidSchedule extends RuntimeException {
    }

    public static class InvalidTask extends RuntimeException {
    }

    public static class MissingApplication extends RuntimeException {
    }

    public static class MissingSchedule extends RuntimeException {
    }

    public static class MissingTask extends RuntimeException {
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
