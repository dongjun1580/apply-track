package com.applytrack.applications.adapter.web;

import com.applytrack.applications.application.ApplicationEditInput;
import com.applytrack.applications.application.ApplicationFailure;
import com.applytrack.applications.application.ApplicationInput;
import com.applytrack.applications.application.ApplicationOperations;
import com.applytrack.applications.application.ApplicationRestoreInput;
import com.applytrack.applications.application.ApplicationStore;
import com.applytrack.applications.application.ApplicationView;
import com.applytrack.auth.application.port.in.CurrentUser;
import java.net.URI;
import java.util.UUID;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/applications")
public class ApplicationController {
    private final ApplicationOperations store;
    private final CurrentUser user;

    public ApplicationController(ApplicationOperations store, CurrentUser user) {
        this.store = store;
        this.user = user;
    }

    @PostMapping
    public ResponseEntity<ApplicationView> save(@RequestBody ApplicationInput input) {
        var view = store.save(user.requireUserId(), input);
        return ResponseEntity.created(URI.create("/api/applications/" + view.id())).body(view);
    }

    @GetMapping("/trash")
    public ApplicationStore.TrashResults trashList(HttpServletRequest request) {
        return store.listTrash(user.requireUserId(), ApplicationTrashQueryParser.parse(request));
    }

    @GetMapping("/{id}")
    public ApplicationView detail(@PathVariable UUID id) {
        return store.detail(user.requireUserId(), id);
    }

    @GetMapping
    public ApplicationStore.Results list(HttpServletRequest request) {
        return store.list(user.requireUserId(), ApplicationListQueryParser.parse(request));
    }

    @PutMapping("/{id}")
    public ApplicationView edit(@PathVariable UUID id, @RequestBody ApplicationEditInput body) {
        if (body == null) {
            throw new IllegalArgumentException("Invalid request");
        }
        return store.edit(user.requireUserId(), id, body);
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> trash(@PathVariable UUID id, HttpServletRequest request) {
        store.trash(user.requireUserId(), id, ApplicationRevisionQueryParser.parse(request));
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/{id}/restore")
    public ApplicationView restore(@PathVariable UUID id, @RequestBody ApplicationRestoreInput body) {
        if (body == null) {
            throw new IllegalArgumentException("Invalid request");
        }
        return store.restore(user.requireUserId(), id, body.revision());
    }

    @PostMapping("/{id}/submission")
    public ApplicationView confirmSubmission(@PathVariable UUID id, @RequestBody SubmissionConfirmation body) {
        if (body == null) {
            throw new ApplicationFailure.InvalidSubmission();
        }
        return store.confirmSubmission(user.requireUserId(), id, body.submittedOn(), body.revision());
    }

    @ExceptionHandler(HttpMessageNotReadableException.class)
    public ResponseEntity<ProblemDetail> invalidJson(HttpMessageNotReadableException cause, HttpServletRequest request) {
        return error(request.getRequestURI().endsWith("/submission")
                ? new ApplicationFailure.InvalidSubmission() : new IllegalArgumentException("Invalid request"));
    }

    @ExceptionHandler({
            IllegalArgumentException.class,
            ApplicationFailure.Missing.class,
            ApplicationFailure.Conflict.class,
            ApplicationFailure.RevisionConflict.class,
            ApplicationFailure.SubmissionConflict.class,
            ApplicationFailure.InvalidSubmission.class
    })
    public ResponseEntity<ProblemDetail> error(RuntimeException error) {
        int status;
        String code;
        String detail;
        if (error instanceof ApplicationFailure.Missing) {
            status = 404;
            code = "APPLICATION_NOT_FOUND";
            detail = "지원 정보를 찾지 못했습니다.";
        } else if (error instanceof ApplicationFailure.RevisionConflict) {
            status = 409;
            code = "REVISION_CONFLICT";
            detail = "지원 정보가 다른 곳에서 변경됐습니다. 최신 내용을 확인해 주세요.";
        } else if (error instanceof ApplicationFailure.SubmissionConflict) {
            status = 409;
            code = "SUBMISSION_CONFLICT";
            detail = "이미 확인한 제출일과 다른 날짜입니다. 제출일 정정은 별도 절차가 필요합니다.";
        } else if (error instanceof ApplicationFailure.Conflict) {
            status = 409;
            code = "REQUEST_CONFLICT";
            detail = "이 저장 요청은 다른 내용으로 처리됐습니다. 저장된 지원을 확인해 주세요.";
        } else if (error instanceof ApplicationFailure.InvalidSubmission) {
            status = 400;
            code = "INVALID_SUBMISSION";
            detail = "제출일과 수정 버전을 확인해 주세요.";
        } else {
            status = 400;
            code = "INVALID_APPLICATION";
            detail = "입력한 지원 정보와 마감 형식을 확인해 주세요.";
        }
        var problem = ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(status), detail);
        problem.setProperty("code", code);
        return ResponseEntity.status(status).body(problem);
    }
}
