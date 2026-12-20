package com.applytrack.letters.adapter.web;

import com.applytrack.files.application.FileFailure;
import com.applytrack.letters.application.LetterFailure;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;

final class LetterErrorResponses {
    private LetterErrorResponses() {
    }

    static ResponseEntity<ProblemDetail> from(RuntimeException error) {
        int status;
        String code;
        String detail;
        if (error instanceof LetterFailure.MissingApplication) {
            status = 404;
            code = "APPLICATION_NOT_FOUND";
            detail = "지원 정보를 찾지 못했습니다.";
        } else if (error instanceof LetterFailure.MissingLetter) {
            status = 404;
            code = "LETTER_NOT_FOUND";
            detail = "초안을 찾지 못했습니다.";
        } else if (error instanceof LetterFailure.RequestConflict) {
            status = 409;
            code = "REQUEST_CONFLICT";
            detail = "이 요청은 다른 내용으로 처리됐습니다. 저장된 초안을 확인해 주세요.";
        } else if (error instanceof LetterFailure.RevisionConflict) {
            status = 409;
            code = "REVISION_CONFLICT";
            detail = "초안 또는 준비 내용이 다른 곳에서 변경됐습니다. 최신 내용을 확인해 주세요.";
        } else if (error instanceof LetterFailure.Closed) {
            status = 409;
            code = "PREPARATION_CLOSED";
            detail = "지원 완료된 지원의 초안은 변경할 수 없습니다.";
        } else if (error instanceof LetterFailure.QuestionsNotConfirmed) {
            status = 409;
            code = "QUESTIONS_NOT_CONFIRMED";
            detail = "확인된 문항이 준비된 뒤에 초안을 만들 수 있습니다.";
        } else if (error instanceof LetterFailure.Confirmed) {
            status = 409;
            code = "LETTER_CONFIRMED";
            detail = "확정된 자기소개서는 변경할 수 없습니다. 새 초안을 만들어 주세요.";
        } else if (error instanceof LetterFailure.NotConfirmed) {
            status = 409;
            code = "LETTER_NOT_CONFIRMED";
            detail = "확정된 자기소개서에서만 새 초안을 만들 수 있습니다.";
        } else if (error instanceof LetterFailure.AnswerLimitExceeded) {
            status = 409;
            code = "ANSWER_LIMIT_EXCEEDED";
            detail = "알려진 글자 수 제한을 넘는 답변이 있습니다. 계산 기준을 확인해 주세요.";
        } else if (error instanceof FileFailure fileFailure) {
            return fileFailure(fileFailure);
        } else {
            status = 400;
            code = "INVALID_LETTER";
            detail = "입력한 초안 정보를 확인해 주세요.";
        }
        var problem = ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(status), detail);
        problem.setProperty("code", code);
        return ResponseEntity.status(status).body(problem);
    }

    private static ResponseEntity<ProblemDetail> fileFailure(FileFailure failure) {
        int status = failure.code() == FileFailure.Code.FILE_NOT_FOUND ? 404 : 400;
        if (failure.code() == FileFailure.Code.FILE_STORAGE_UNAVAILABLE) {
            status = 503;
        }
        var problem = ProblemDetail.forStatusAndDetail(
                HttpStatusCode.valueOf(status),
                "초안에 연결된 파일 정보를 확인하지 못했습니다."
        );
        problem.setProperty("code", failure.code().name());
        return ResponseEntity.status(status).body(problem);
    }
}
