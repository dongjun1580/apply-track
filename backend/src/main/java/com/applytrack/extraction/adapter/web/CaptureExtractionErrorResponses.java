package com.applytrack.extraction.adapter.web;

import com.applytrack.extraction.application.ExtractionFailure;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;

final class CaptureExtractionErrorResponses {
    private CaptureExtractionErrorResponses() {
    }

    static ResponseEntity<ProblemDetail> from(RuntimeException error) {
        int status;
        String code;
        String detail;
        if (error instanceof ExtractionFailure.MissingApplication) {
            status = 404;
            code = "APPLICATION_NOT_FOUND";
            detail = "지원 정보를 찾지 못했습니다.";
        } else if (error instanceof ExtractionFailure.MissingCapture) {
            status = 404;
            code = "CAPTURE_NOT_FOUND";
            detail = "캡처를 찾지 못했습니다.";
        } else if (error instanceof ExtractionFailure.MissingExtraction) {
            status = 404;
            code = "EXTRACTION_NOT_FOUND";
            detail = "추출 작업을 찾지 못했습니다.";
        } else if (error instanceof ExtractionFailure.RequestConflict) {
            status = 409;
            code = "REQUEST_CONFLICT";
            detail = "이 요청은 다른 내용으로 처리됐습니다. 저장된 추출 작업을 확인해 주세요.";
        } else if (error instanceof ExtractionFailure.InProgress) {
            status = 409;
            code = "EXTRACTION_IN_PROGRESS";
            detail = "같은 캡처의 추출이 이미 진행 중입니다.";
        } else if (error instanceof ExtractionFailure.InvalidRetry) {
            status = 409;
            code = "INVALID_RETRY";
            detail = "실패한 추출만 같은 캡처에서 다시 요청할 수 있습니다.";
        } else if (error instanceof ExtractionFailure.NotReady) {
            status = 409;
            code = "EXTRACTION_NOT_READY";
            detail = "추출이 끝난 뒤에 미리보기를 볼 수 있습니다.";
        } else if (error instanceof ExtractionFailure.Closed) {
            status = 409;
            code = "PREPARATION_CLOSED";
            detail = "지원 완료된 지원의 준비 내용은 변경할 수 없습니다.";
        } else if (error instanceof ExtractionFailure.RateLimited) {
            status = 429;
            code = "EXTRACTION_RATE_LIMITED";
            detail = "진행 중인 추출이 많아 잠시 후 다시 요청해 주세요.";
        } else if (error instanceof ExtractionFailure.Unavailable) {
            status = 503;
            code = "EXTRACTION_UNAVAILABLE";
            detail = "지금은 새 캡처 판독을 시작할 수 없습니다.";
        } else if (error instanceof ExtractionFailure.LimitExceeded) {
            status = 413;
            code = "LIMIT_EXCEEDED";
            detail = "이 캡처는 자동 판독 한도를 넘어 다시 캡처해 주세요.";
        } else {
            status = 400;
            code = "INVALID_EXTRACTION";
            detail = "입력한 추출 요청을 확인해 주세요.";
        }
        var problem = ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(status), detail);
        problem.setProperty("code", code);
        return ResponseEntity.status(status).body(problem);
    }
}
