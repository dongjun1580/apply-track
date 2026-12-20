package com.applytrack.documents.application;

public final class DocumentFailure {
    private DocumentFailure() {
    }

    public static class Invalid extends RuntimeException {
    }

    public static class MissingDocument extends RuntimeException {
    }

    public static class MissingVersion extends RuntimeException {
    }

    public static class MissingApplication extends RuntimeException {
    }

    public static class RequestConflict extends RuntimeException {
    }

    public static class RevisionConflict extends RuntimeException {
    }

    public static class ApplicationNotSubmitted extends RuntimeException {
    }

    public static class SubmittedDocumentExists extends RuntimeException {
    }

    public static class MissingLetter extends RuntimeException {
    }

    public static class LetterNotConfirmed extends RuntimeException {
    }
}
