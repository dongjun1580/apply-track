package com.applytrack.planning.adapter.web;

import com.applytrack.planning.application.PlanningFailure;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;

final class PlanningErrorResponses {
    private PlanningErrorResponses() {
    }

    static ResponseEntity<ProblemDetail> from(RuntimeException error) {
        int status;
        String code;
        String detail;
        if (error instanceof PlanningFailure.MissingApplication) {
            status = 404;
            code = "APPLICATION_NOT_FOUND";
            detail = "지원 정보를 찾지 못했습니다.";
        } else if (error instanceof PlanningFailure.MissingSchedule) {
            status = 404;
            code = "SCHEDULE_NOT_FOUND";
            detail = "일정을 찾지 못했습니다.";
        } else if (error instanceof PlanningFailure.MissingTask) {
            status = 404;
            code = "TASK_NOT_FOUND";
            detail = "할 일을 찾지 못했습니다.";
        } else if (error instanceof PlanningFailure.MissingStage) {
            status = 404;
            code = "STAGE_NOT_FOUND";
            detail = "전형을 찾지 못했습니다.";
        } else if (error instanceof PlanningFailure.RequestConflict) {
            status = 409;
            code = "REQUEST_CONFLICT";
            detail = "이 요청은 다른 내용으로 처리됐습니다. 저장된 일정 또는 할 일을 확인해 주세요.";
        } else if (error instanceof PlanningFailure.RevisionConflict) {
            status = 409;
            code = "REVISION_CONFLICT";
            detail = "일정 또는 할 일이 다른 곳에서 변경됐습니다. 최신 내용을 확인해 주세요.";
        } else if (error instanceof PlanningFailure.NotSubmitted) {
            status = 409;
            code = "APPLICATION_NOT_SUBMITTED";
            detail = "지원 완료로 확인된 뒤에 일정을 기록할 수 있습니다.";
        } else if (error instanceof PlanningFailure.InvalidTask) {
            status = 400;
            code = "INVALID_TASK";
            detail = "입력한 할 일 정보를 확인해 주세요.";
        } else {
            status = 400;
            code = "INVALID_SCHEDULE";
            detail = "입력한 일정 정보를 확인해 주세요.";
        }
        var problem = ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(status), detail);
        problem.setProperty("code", code);
        return ResponseEntity.status(status).body(problem);
    }
}
