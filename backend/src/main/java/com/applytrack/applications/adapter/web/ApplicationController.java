package com.applytrack.applications.adapter.web;
import java.util.UUID;
import java.net.URI;
import com.applytrack.applications.application.*;
import com.applytrack.applications.application.ApplicationFailure;
import com.applytrack.auth.application.port.in.CurrentUser;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.*;
@RestController @RequestMapping("/api/applications") public class ApplicationController {
    private final ApplicationOperations store;
    private final CurrentUser user;
    public ApplicationController(ApplicationOperations store,CurrentUser user){
        this.store=store;
        this.user=user;
    }
    @PostMapping public ResponseEntity<ApplicationView> save(@RequestBody ApplicationInput input){
        var view=store.save(user.requireUserId(),input);
        return ResponseEntity.created(URI.create("/api/applications/"+view.id())).body(view);
    }
    @GetMapping("/{id}") public ApplicationView detail(@PathVariable UUID id){
        return store.detail(user.requireUserId(),id);
    }
    @GetMapping public ApplicationStore.Results list(@RequestParam(defaultValue="0")int page,@RequestParam(defaultValue="20")int size,@RequestParam(required=false)String submissionStatus){
        return store.list(user.requireUserId(),page,size,submissionStatus);
    }
    @ExceptionHandler({
        IllegalArgumentException.class,ApplicationFailure.Missing.class,ApplicationFailure.Conflict.class}
        ) public ResponseEntity<ProblemDetail> error(RuntimeException error){
            int status=error instanceof ApplicationFailure.Missing?404:error instanceof ApplicationFailure.Conflict?409:400;
            String detail = status == 404 ? "지원 정보를 찾지 못했습니다."
                    : status == 409 ? "이 저장 요청은 다른 내용으로 처리됐습니다. 저장된 지원을 확인해 주세요."
                    : "입력한 지원 정보와 마감 형식을 확인해 주세요.";
            var p=ProblemDetail.forStatusAndDetail(HttpStatusCode.valueOf(status),detail);
            p.setProperty("code",status==404?"APPLICATION_NOT_FOUND":status==409?"REQUEST_CONFLICT":"INVALID_APPLICATION");
            return ResponseEntity.status(status).body(p);
        }
    }
