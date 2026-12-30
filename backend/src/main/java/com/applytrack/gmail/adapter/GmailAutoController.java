package com.applytrack.gmail.adapter;

import com.applytrack.auth.application.port.in.CurrentUser;
import com.applytrack.gmail.application.GmailAuto;
import com.applytrack.gmail.application.GmailAuto.AutoStatus;
import com.applytrack.gmail.application.GmailInbox;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/gmail/auto")
class GmailAutoController {
    private final CurrentUser user;
    private final GmailAuto auto;

    GmailAutoController(CurrentUser user, GmailAuto auto) {
        this.user = user;
        this.auto = auto;
    }

    @GetMapping
    AutoStatus status() { return auto.autoStatus(user.requireUserId()); }

    @PostMapping("/enable")
    AutoStatus enable() { return auto.enable(user.requireUserId()); }

    @PostMapping("/disable")
    AutoStatus disable() { return auto.disable(user.requireUserId()); }

    @ExceptionHandler(GmailInbox.Conflict.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    void conflict() {}
}
