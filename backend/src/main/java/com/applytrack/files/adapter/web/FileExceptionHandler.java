package com.applytrack.files.adapter.web;

import com.applytrack.files.application.FileFailure;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MissingServletRequestParameterException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;

@RestControllerAdvice(assignableTypes = FileController.class)
public class FileExceptionHandler {
    @ExceptionHandler(FileFailure.class)
    public ResponseEntity<ProblemDetail> fileFailure(FileFailure failure) {
        return problem(failure.code());
    }

    @ExceptionHandler({
            MaxUploadSizeExceededException.class
    })
    public ResponseEntity<ProblemDetail> tooLarge(Exception ignored) {
        return problem(FileFailure.Code.FILE_TOO_LARGE);
    }

    @ExceptionHandler({
            MultipartException.class,
            MissingServletRequestParameterException.class,
            MissingServletRequestPartException.class,
            MethodArgumentTypeMismatchException.class,
            HttpMediaTypeNotSupportedException.class
    })
    public ResponseEntity<ProblemDetail> invalidMultipart(Exception error) {
        if (isOversize(error)) {
            return problem(FileFailure.Code.FILE_TOO_LARGE);
        }
        return problem(FileFailure.Code.INVALID_FILE);
    }

    static ResponseEntity<ProblemDetail> problem(FileFailure.Code code) {
        int status;
        String detail;
        switch (code) {
            case FILE_TOO_LARGE -> {
                status = 413;
                detail = "파일 크기는 10MiB 이하여야 합니다.";
            }
            case UNSUPPORTED_FILE -> {
                status = 415;
                detail = "PDF, DOCX, PNG 또는 JPEG 파일만 올릴 수 있습니다.";
            }
            case FILE_NOT_FOUND -> {
                status = 404;
                detail = "파일을 찾지 못했습니다.";
            }
            case FILE_STORAGE_UNAVAILABLE -> {
                status = 503;
                detail = "파일을 저장하거나 읽지 못했습니다. 잠시 후 다시 시도해 주세요.";
            }
            case REQUEST_CONFLICT -> {
                status = 409;
                detail = "이 업로드 요청은 다른 내용으로 처리됐습니다. 새 업로드로 다시 시도해 주세요.";
            }
            case UPLOAD_IN_PROGRESS -> {
                status = 409;
                detail = "같은 업로드 요청을 처리하고 있습니다. 잠시 후 결과를 확인해 주세요.";
            }
            case UPLOAD_FAILED -> {
                status = 409;
                detail = "이전 업로드가 실패했습니다. 새 업로드 요청으로 다시 시도해 주세요.";
            }
            default -> {
                status = 400;
                detail = "파일과 요청 정보를 확인해 주세요.";
            }
        }
        var problem = ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(status), detail);
        problem.setProperty("code", code.name());
        return ResponseEntity.status(status).body(problem);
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
