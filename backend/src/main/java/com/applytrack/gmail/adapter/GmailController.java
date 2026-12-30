package com.applytrack.gmail.adapter;

import com.applytrack.auth.application.port.in.CurrentUser;
import com.applytrack.gmail.application.GmailConsent;
import jakarta.servlet.http.HttpServletRequest;
import java.net.URI;
import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.AuthenticationException;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/gmail")
class GmailController {
    private final GmailConsent consent;
    private final CurrentUser user;
    private final String frontend;

    GmailController(GmailConsent consent, CurrentUser user, @Value("${applytrack.frontend-url}") String frontend) {
        this.consent = consent;
        this.user = user;
        this.frontend = frontend;
    }

    @GetMapping("/status")
    GmailConsent.Status status() { return consent.status(user.requireUserId()); }

    @PostMapping("/connect")
    ResponseEntity<GmailConsent.Start> start(HttpServletRequest request) {
        var start = consent.start(user.requireUserId(), request.getSession().getId());
        return start == null ? ResponseEntity.status(409).build() : ResponseEntity.ok(start);
    }

    @PostMapping("/disconnect")
    GmailConsent.Status disconnect() { return consent.disconnect(user.requireUserId()); }

    @GetMapping("/callback")
    ResponseEntity<Void> callback(HttpServletRequest request) {
        var result = GmailConsent.Result.FAILED;
        var session = request.getSession(false);
        if (session != null && request.getParameterMap().values().stream().allMatch(values -> values.length == 1)) {
            try {
                result = consent.finish(user.requireUserId(), session.getId(), request.getParameter("state"),
                        request.getParameter("code"), request.getParameter("error"));
            } catch (AuthenticationException expired) {
                result = GmailConsent.Result.FAILED;
            }
        }
        return ResponseEntity.status(303).header("Referrer-Policy", "no-referrer")
                .location(URI.create(frontend + "/gmail?result=" + result.name().toLowerCase(Locale.ROOT))).build();
    }
}
