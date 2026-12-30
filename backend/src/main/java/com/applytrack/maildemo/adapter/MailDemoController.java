package com.applytrack.maildemo.adapter;

import com.applytrack.auth.application.port.in.CurrentUser;
import com.applytrack.maildemo.application.MailDemo;
import com.applytrack.maildemo.application.MailDemo.Inbox;
import com.applytrack.maildemo.application.MailDemo.Status;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/mail-demo")
public class MailDemoController {
    private final CurrentUser user;
    private final MailDemo demo;

    public MailDemoController(CurrentUser user, MailDemo demo) {
        this.user = user;
        this.demo = demo;
    }

    @GetMapping
    public Inbox inbox() {
        return demo.get(user.requireUserId());
    }

    @PostMapping("/connect")
    public Inbox connect() {
        return demo.connect(user.requireUserId());
    }

    @PostMapping("/disconnect")
    public Inbox disconnect() {
        return demo.disconnect(user.requireUserId());
    }

    @PostMapping("/sync")
    public Inbox sync() {
        return demo.sync(user.requireUserId(), false);
    }

    @PostMapping("/fail")
    public Inbox simulateFailure() {
        return demo.sync(user.requireUserId(), true);
    }

    @PostMapping("/messages/{id}/review")
    public Inbox review(@PathVariable String id) {
        return demo.decide(user.requireUserId(), id, Status.REVIEWED);
    }

    @PostMapping("/messages/{id}/ignore")
    public Inbox ignore(@PathVariable String id) {
        return demo.decide(user.requireUserId(), id, Status.IGNORED);
    }

    @ExceptionHandler(MailDemo.Conflict.class)
    public ProblemDetail conflict() {
        var problem = ProblemDetail.forStatusAndDetail(HttpStatus.CONFLICT, "모의 메일 연결 또는 검토 상태를 다시 확인하세요.");
        problem.setProperty("code", "MAIL_DEMO_CONFLICT");
        return problem;
    }

    @ExceptionHandler(MailDemo.MissingMessage.class)
    public ProblemDetail missing() {
        var problem = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "예시 메일을 찾을 수 없습니다.");
        problem.setProperty("code", "MAIL_DEMO_NOT_FOUND");
        return problem;
    }
}
