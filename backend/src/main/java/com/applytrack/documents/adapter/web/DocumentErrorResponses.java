package com.applytrack.documents.adapter.web;

import com.applytrack.documents.application.DocumentFailure;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;

final class DocumentErrorResponses {
    private DocumentErrorResponses() {
    }

    static ResponseEntity<ProblemDetail> from(RuntimeException error) {
        int status;
        String code;
        String detail;
        if (error instanceof DocumentFailure.MissingDocument) {
            status = 404;
            code = "DOCUMENT_NOT_FOUND";
            detail = "문서를 찾지 못했습니다.";
        } else if (error instanceof DocumentFailure.MissingVersion) {
            status = 404;
            code = "DOCUMENT_VERSION_NOT_FOUND";
            detail = "문서 버전을 찾지 못했습니다.";
        } else if (error instanceof DocumentFailure.MissingApplication) {
            status = 404;
            code = "APPLICATION_NOT_FOUND";
            detail = "지원 정보를 찾지 못했습니다.";
        } else if (error instanceof DocumentFailure.RequestConflict) {
            status = 409;
            code = "REQUEST_CONFLICT";
            detail = "이 요청은 다른 내용으로 처리됐습니다. 저장된 문서를 확인해 주세요.";
        } else if (error instanceof DocumentFailure.RevisionConflict) {
            status = 409;
            code = "REVISION_CONFLICT";
            detail = "문서가 다른 곳에서 변경됐습니다. 최신 내용을 확인해 주세요.";
        } else if (error instanceof DocumentFailure.ApplicationNotSubmitted) {
            status = 409;
            code = "APPLICATION_NOT_SUBMITTED";
            detail = "지원 완료로 확인된 지원에만 제출 서류를 보관할 수 있습니다.";
        } else if (error instanceof DocumentFailure.SubmittedDocumentExists) {
            status = 409;
            code = "SUBMITTED_DOCUMENT_EXISTS";
            detail = "이 지원에는 같은 종류의 제출 서류가 이미 보관되어 있습니다.";
        } else if (error instanceof DocumentFailure.MissingLetter) {
            status = 404;
            code = "LETTER_NOT_FOUND";
            detail = "자기소개서를 찾지 못했습니다.";
        } else if (error instanceof DocumentFailure.LetterNotConfirmed) {
            status = 409;
            code = "LETTER_NOT_CONFIRMED";
            detail = "확정된 자기소개서만 제출 서류로 보관할 수 있습니다.";
        } else {
            status = 400;
            code = "INVALID_DOCUMENT";
            detail = "입력한 문서 정보를 확인해 주세요.";
        }
        var problem = ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(status), detail);
        problem.setProperty("code", code);
        return ResponseEntity.status(status).body(problem);
    }
}
