package com.applytrack.extraction.adapter.web;

import com.applytrack.extraction.application.ExtractionFailure;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;

final class ExtractionErrorResponses {
    private ExtractionErrorResponses() {
    }

    static ResponseEntity<ProblemDetail> from(RuntimeException error) {
        int status;
        String code;
        String detail;
        if (error instanceof ExtractionFailure.MissingVersion) {
            status = 404;
            code = "DOCUMENT_VERSION_NOT_FOUND";
            detail = "문서 버전을 찾지 못했습니다.";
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
            detail = "같은 문서 버전의 추출이 이미 진행 중입니다.";
        } else if (error instanceof ExtractionFailure.InvalidRetry) {
            status = 409;
            code = "INVALID_RETRY";
            detail = "실패한 추출만 같은 문서 버전에서 다시 요청할 수 있습니다.";
        } else if (error instanceof ExtractionFailure.NotReady) {
            status = 409;
            code = "EXTRACTION_NOT_READY";
            detail = "추출이 끝난 뒤에 미리보기를 볼 수 있습니다.";
        } else if (error instanceof ExtractionFailure.NotSucceeded) {
            status = 409;
            code = "EXTRACTION_NOT_SUCCEEDED";
            detail = "성공한 추출만 검토할 수 있습니다.";
        } else if (error instanceof ExtractionFailure.RevisionConflict) {
            status = 409;
            code = "REVISION_CONFLICT";
            detail = "추출 검토 정보가 다른 곳에서 변경됐습니다. 최신 내용을 확인해 주세요.";
        } else if (error instanceof ExtractionFailure.RateLimited) {
            status = 429;
            code = "EXTRACTION_RATE_LIMITED";
            detail = "진행 중인 추출이 많아 잠시 후 다시 요청해 주세요.";
        } else if (error instanceof ExtractionFailure.Unavailable) {
            status = 503;
            code = "EXTRACTION_UNAVAILABLE";
            detail = "지금은 새 문서 추출을 시작할 수 없습니다.";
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
