package com.applytrack.lettergeneration.adapter.web;

import com.applytrack.files.application.FileFailure;
import com.applytrack.lettergeneration.application.LetterGenerationFailure;
import com.applytrack.letters.application.LetterFailure;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;

final class LetterGenerationErrorResponses {
    private LetterGenerationErrorResponses() {
    }

    static ResponseEntity<ProblemDetail> from(RuntimeException error) {
        int status;
        String code;
        String detail;
        if (error instanceof LetterGenerationFailure.MissingApplication
                || error instanceof LetterFailure.MissingApplication) {
            status = 404;
            code = "APPLICATION_NOT_FOUND";
            detail = "지원 정보를 찾지 못했습니다.";
        } else if (error instanceof LetterGenerationFailure.MissingExtraction) {
            status = 404;
            code = "EXTRACTION_NOT_FOUND";
            detail = "추출 작업을 찾지 못했습니다.";
        } else if (error instanceof LetterGenerationFailure.MissingJob) {
            status = 404;
            code = "LETTER_GENERATION_NOT_FOUND";
            detail = "생성 작업을 찾지 못했습니다.";
        } else if (error instanceof LetterGenerationFailure.PrivacyReviewRequired) {
            status = 400;
            code = "GENERATION_PRIVACY_REVIEW_REQUIRED";
            detail = "Review and confirm transmission text after removing private information.";
        } else if (error instanceof LetterGenerationFailure.ConsentRequired) {
            status = 400;
            code = "CONSENT_REQUIRED";
            detail = "전송 자료와 미완료 출처 확인에 동의해야 합니다.";
        } else if (error instanceof LetterGenerationFailure.RequestConflict
                || error instanceof LetterFailure.RequestConflict) {
            status = 409;
            code = "REQUEST_CONFLICT";
            detail = "이 요청은 다른 내용으로 처리됐습니다. 저장된 작업을 확인해 주세요.";
        } else if (error instanceof LetterGenerationFailure.PolicyChanged) {
            status = 409;
            code = "GENERATION_POLICY_CHANGED";
            detail = "생성 대상 제공자 또는 모델이 바뀌었습니다. 현재 대상을 확인한 뒤 다시 동의해 주세요.";
        } else if (error instanceof LetterGenerationFailure.RevisionConflict) {
            status = 409;
            code = "REVISION_CONFLICT";
            detail = "지원 또는 준비 내용이 다른 곳에서 변경됐습니다. 최신 내용을 확인해 주세요.";
        } else if (error instanceof LetterGenerationFailure.Closed) {
            status = 409;
            code = "PREPARATION_CLOSED";
            detail = "지원 완료된 지원에서는 새 생성이나 가져오기를 할 수 없습니다.";
        } else if (error instanceof LetterGenerationFailure.QuestionsNotConfirmed) {
            status = 409;
            code = "QUESTIONS_NOT_CONFIRMED";
            detail = "확인된 문항이 준비된 뒤에 생성할 수 있습니다.";
        } else if (error instanceof LetterGenerationFailure.SourceRequired) {
            status = 409;
            code = "SOURCE_REQUIRED";
            detail = "현재 선택한 이력서와 자기소개서 버전이 필요합니다.";
        } else if (error instanceof LetterGenerationFailure.SourceTextMissing) {
            status = 409;
            code = "SOURCE_TEXT_MISSING";
            detail = "검토된 추출 본문이 없어 생성할 수 없습니다.";
        } else if (error instanceof LetterGenerationFailure.InputTooLarge) {
            status = 413;
            code = "INPUT_TOO_LARGE";
            detail = "생성 입력 합계가 허용 길이를 넘습니다.";
        } else if (error instanceof LetterGenerationFailure.InProgress) {
            status = 409;
            code = "GENERATION_IN_PROGRESS";
            detail = "같은 지원의 생성이 이미 진행 중입니다.";
        } else if (error instanceof LetterGenerationFailure.RateLimited) {
            status = 429;
            code = "GENERATION_RATE_LIMITED";
            detail = "진행 중인 생성이 있어 잠시 후 다시 요청해 주세요.";
        } else if (error instanceof LetterGenerationFailure.InvalidRetry) {
            status = 409;
            code = "INVALID_RETRY";
            detail = "실패한 작업만 다시 요청할 수 있습니다.";
        } else if (error instanceof LetterGenerationFailure.Unavailable) {
            status = 503;
            code = "LETTER_GENERATION_UNAVAILABLE";
            detail = "지금은 새 자기소개서 생성을 시작할 수 없습니다.";
        } else if (error instanceof LetterGenerationFailure.Stale) {
            status = 409;
            code = "GENERATION_STALE";
            detail = "생성 당시 입력이 바뀌었습니다. 새로 생성하거나 직접 작성해 주세요.";
        } else if (error instanceof LetterGenerationFailure.NotSucceeded) {
            status = 409;
            code = "GENERATION_NOT_SUCCEEDED";
            detail = "성공한 생성 결과만 가져올 수 있습니다.";
        } else if (error instanceof FileFailure fileFailure) {
            return fileFailure(fileFailure);
        } else {
            status = 400;
            code = "INVALID_LETTER";
            detail = "입력한 생성 요청을 확인해 주세요.";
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
                "생성 입력에 연결된 파일 정보를 확인하지 못했습니다."
        );
        problem.setProperty("code", failure.code().name());
        return ResponseEntity.status(status).body(problem);
    }
}
