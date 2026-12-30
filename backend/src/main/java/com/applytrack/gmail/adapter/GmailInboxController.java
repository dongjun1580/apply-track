package com.applytrack.gmail.adapter;

import com.applytrack.auth.application.port.in.CurrentUser;
import com.applytrack.gmail.application.GmailInbox;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/gmail")
class GmailInboxController {
    private final CurrentUser user;
    private final GmailInbox inbox;

    GmailInboxController(CurrentUser user, GmailInbox inbox) {
        this.user = user;
        this.inbox = inbox;
    }

    @GetMapping("/inbox")
    GmailInbox.View get() { return inbox.get(user.requireUserId()); }

    @PostMapping("/sync")
    GmailInbox.View sync() { return inbox.sync(user.requireUserId()); }

    @PostMapping("/company/{applicationId}")
    GmailInbox.CompanyView company(@PathVariable UUID applicationId) {
        return inbox.company(user.requireUserId(), applicationId);
    }

    @PostMapping("/messages/{id}/link/{applicationId}")
    GmailInbox.View link(@PathVariable String id, @PathVariable UUID applicationId) {
        return inbox.link(user.requireUserId(), id, applicationId);
    }

    @PostMapping("/messages/{id}/unlink/{applicationId}")
    GmailInbox.View unlink(@PathVariable String id, @PathVariable UUID applicationId) {
        return inbox.unlink(user.requireUserId(), id, applicationId);
    }

    @PostMapping("/messages/{id}/ignore")
    GmailInbox.View ignore(@PathVariable String id) { return inbox.ignore(user.requireUserId(), id); }

    @ExceptionHandler(GmailInbox.InvalidCompany.class)
    @ResponseStatus(HttpStatus.UNPROCESSABLE_ENTITY)
    void invalidCompany() {}

    @ExceptionHandler(GmailInbox.ProviderFailure.class)
    @ResponseStatus(HttpStatus.BAD_GATEWAY)
    void providerFailure() {}

    @ExceptionHandler(GmailInbox.Conflict.class)
    @ResponseStatus(HttpStatus.CONFLICT)
    void conflict() {}

    @ExceptionHandler(GmailInbox.Missing.class)
    @ResponseStatus(HttpStatus.NOT_FOUND)
    void missing() {}
}
