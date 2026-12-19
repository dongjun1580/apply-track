package com.applytrack.auth.adapter.web;

import java.util.Map;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class AuthenticationController {
    private final ObjectProvider<ClientRegistrationRepository> registrations;

    public AuthenticationController(ObjectProvider<ClientRegistrationRepository> registrations) {
        this.registrations = registrations;
    }

    @GetMapping("/api/auth/status")
    Map<String, Boolean> status() {
        return Map.of("googleConfigured", registrations.getIfAvailable() != null);
    }

    @GetMapping("/api/auth/csrf")
    Map<String, String> csrf(CsrfToken token) {
        return Map.of("token", token.getToken(), "headerName", token.getHeaderName());
    }

    @GetMapping("/api/auth/session")
    Map<String, Object> session(org.springframework.security.core.Authentication authentication) {
        if (authentication.getPrincipal() instanceof org.springframework.security.oauth2.core.oidc.user.OidcUser user) {
            return Map.of("authenticated", true, "displayName", user.getFullName() == null ? "사용자" : user.getFullName());
        }
        throw new org.springframework.web.server.ResponseStatusException(org.springframework.http.HttpStatus.UNAUTHORIZED);
    }
}
