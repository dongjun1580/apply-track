package com.applytrack.preparationsources.adapter.web;

import com.applytrack.preparationsources.application.SourceSelectionFailure;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;

final class SourceSelectionErrorResponses {
    private SourceSelectionErrorResponses() {
    }

    static ResponseEntity<ProblemDetail> from(RuntimeException error) {
        int status;
        String code;
        String detail;
        if (error instanceof SourceSelectionFailure.MissingApplication) {
            status = 404;
            code = "APPLICATION_NOT_FOUND";
            detail = "지원 정보를 찾지 못했습니다.";
        } else if (error instanceof SourceSelectionFailure.MissingVersion) {
            status = 404;
            code = "DOCUMENT_VERSION_NOT_FOUND";
            detail = "문서 버전을 찾지 못했습니다.";
        } else if (error instanceof SourceSelectionFailure.RevisionConflict) {
            status = 409;
            code = "REVISION_CONFLICT";
            detail = "준비 내용이 다른 곳에서 변경됐습니다. 최신 내용을 확인해 주세요.";
        } else if (error instanceof SourceSelectionFailure.Closed) {
            status = 409;
            code = "PREPARATION_CLOSED";
            detail = "지원 완료된 지원의 준비 내용은 변경할 수 없습니다.";
        } else {
            status = 400;
            code = "INVALID_SOURCE_SELECTION";
            detail = "입력한 기본 문서 선택을 확인해 주세요.";
        }
        var problem = ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(status), detail);
        problem.setProperty("code", code);
        return ResponseEntity.status(status).body(problem);
    }
}
