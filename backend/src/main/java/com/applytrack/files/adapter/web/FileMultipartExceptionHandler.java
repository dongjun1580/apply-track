package com.applytrack.files.adapter.web;

import com.applytrack.files.application.FileFailure;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;

@RestControllerAdvice
public class FileMultipartExceptionHandler {
    // ReadyFileQuery is also called by document controllers.
    @ExceptionHandler(FileFailure.class)
    public ResponseEntity<ProblemDetail> fileFailure(FileFailure failure) {
        return FileExceptionHandler.problem(failure.code());
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ProblemDetail> tooLarge(MaxUploadSizeExceededException ignored) {
        return FileExceptionHandler.problem(FileFailure.Code.FILE_TOO_LARGE);
    }

    @ExceptionHandler(MultipartException.class)
    public ResponseEntity<ProblemDetail> multipart(MultipartException error) {
        if (isOversize(error)) {
            return FileExceptionHandler.problem(FileFailure.Code.FILE_TOO_LARGE);
        }
        return FileExceptionHandler.problem(FileFailure.Code.INVALID_FILE);
    }

    private static boolean isOversize(Throwable error) {
        while (error != null) {
            if (error instanceof MaxUploadSizeExceededException) {
                return true;
            }
            String name = error.getClass().getName();
            if (name.contains("SizeLimitExceeded") || name.contains("MaxUploadSize")) {
                return true;
            }
            error = error.getCause();
        }
        return false;
    }
}
