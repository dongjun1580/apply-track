package com.applytrack.files.application;

public final class FileFailure extends RuntimeException {
    public enum Code {
        INVALID_FILE,
        FILE_TOO_LARGE,
        UNSUPPORTED_FILE,
        FILE_NOT_FOUND,
        FILE_STORAGE_UNAVAILABLE,
        REQUEST_CONFLICT,
        UPLOAD_IN_PROGRESS,
        UPLOAD_FAILED
    }

    private final Code code;

    public FileFailure(Code code) {
        super(code.name());
        this.code = code;
    }

    public Code code() {
        return code;
    }

    public static FileFailure invalidFile() {
        return new FileFailure(Code.INVALID_FILE);
    }

    public static FileFailure tooLarge() {
        return new FileFailure(Code.FILE_TOO_LARGE);
    }

    public static FileFailure unsupported() {
        return new FileFailure(Code.UNSUPPORTED_FILE);
    }

    public static FileFailure notFound() {
        return new FileFailure(Code.FILE_NOT_FOUND);
    }

    public static FileFailure storageUnavailable() {
        return new FileFailure(Code.FILE_STORAGE_UNAVAILABLE);
    }

    public static FileFailure requestConflict() {
        return new FileFailure(Code.REQUEST_CONFLICT);
    }

    public static FileFailure uploadInProgress() {
        return new FileFailure(Code.UPLOAD_IN_PROGRESS);
    }

    public static FileFailure uploadFailed() {
        return new FileFailure(Code.UPLOAD_FAILED);
    }

    public static FileFailure fromValidation(IllegalArgumentException error) {
        return switch (error.getMessage()) {
            case "FILE_TOO_LARGE" -> tooLarge();
            case "UNSUPPORTED_FILE" -> unsupported();
            default -> invalidFile();
        };
    }
}
