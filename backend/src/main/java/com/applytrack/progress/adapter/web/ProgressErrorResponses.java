package com.applytrack.progress.adapter.web;

import com.applytrack.progress.application.ProgressFailure;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;

final class ProgressErrorResponses {
    private ProgressErrorResponses() {
    }

    static ResponseEntity<ProblemDetail> from(RuntimeException error) {
        int status;
        String code;
        String detail;
        if (error instanceof ProgressFailure.MissingApplication) {
            status = 404;
            code = "APPLICATION_NOT_FOUND";
            detail = "지원 정보를 찾지 못했습니다.";
        } else if (error instanceof ProgressFailure.MissingStage) {
            status = 404;
            code = "STAGE_NOT_FOUND";
            detail = "전형을 찾지 못했습니다.";
        } else if (error instanceof ProgressFailure.RequestConflict) {
            status = 409;
            code = "REQUEST_CONFLICT";
            detail = "이 요청은 다른 내용으로 처리됐습니다. 저장된 전형을 확인해 주세요.";
        } else if (error instanceof ProgressFailure.RevisionConflict) {
            status = 409;
            code = "REVISION_CONFLICT";
            detail = "전형 또는 전체 결과가 다른 곳에서 변경됐습니다. 최신 내용을 확인해 주세요.";
        } else if (error instanceof ProgressFailure.NotSubmitted) {
            status = 409;
            code = "APPLICATION_NOT_SUBMITTED";
            detail = "지원 완료로 확인된 뒤에 전형과 결과를 기록할 수 있습니다.";
        } else if (error instanceof ProgressFailure.InvalidStage) {
            status = 400;
            code = "INVALID_STAGE";
            detail = "입력한 전형 정보를 확인해 주세요.";
        } else {
            status = 400;
            code = "INVALID_PROGRESS";
            detail = "입력한 전체 결과 정보를 확인해 주세요.";
        }
        var problem = ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(status), detail);
        problem.setProperty("code", code);
        return ResponseEntity.status(status).body(problem);
    }
}
