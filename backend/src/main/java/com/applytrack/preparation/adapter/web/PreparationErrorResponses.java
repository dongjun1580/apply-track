package com.applytrack.preparation.adapter.web;

import com.applytrack.preparation.application.PreparationFailure;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;

final class PreparationErrorResponses {
    private PreparationErrorResponses() {
    }

    static ResponseEntity<ProblemDetail> from(RuntimeException error) {
        int status;
        String code;
        String detail;
        if (error instanceof PreparationFailure.MissingApplication) {
            status = 404;
            code = "APPLICATION_NOT_FOUND";
            detail = "지원 정보를 찾지 못했습니다.";
        } else if (error instanceof PreparationFailure.MissingCapture) {
            status = 404;
            code = "CAPTURE_NOT_FOUND";
            detail = "캡처를 찾지 못했습니다.";
        } else if (error instanceof PreparationFailure.RequestConflict) {
            status = 409;
            code = "REQUEST_CONFLICT";
            detail = "이 요청은 다른 내용으로 처리됐습니다. 저장된 캡처를 확인해 주세요.";
        } else if (error instanceof PreparationFailure.RevisionConflict) {
            status = 409;
            code = "REVISION_CONFLICT";
            detail = "준비 내용이 다른 곳에서 변경됐습니다. 최신 내용을 확인해 주세요.";
        } else if (error instanceof PreparationFailure.Closed) {
            status = 409;
            code = "PREPARATION_CLOSED";
            detail = "지원 완료된 지원의 준비 내용은 변경할 수 없습니다.";
        } else if (error instanceof PreparationFailure.CaptureLimitReached) {
            status = 409;
            code = "CAPTURE_LIMIT_REACHED";
            detail = "캡처는 최대 20개까지 보관할 수 있습니다.";
        } else if (error instanceof PreparationFailure.CaptureExists) {
            status = 409;
            code = "CAPTURE_EXISTS";
            detail = "이 파일은 이미 이 지원의 캡처로 연결되어 있습니다.";
        } else {
            status = 400;
            code = "INVALID_PREPARATION";
            detail = "입력한 준비 정보를 확인해 주세요.";
        }
        var problem = ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(status), detail);
        problem.setProperty("code", code);
        return ResponseEntity.status(status).body(problem);
    }
}
