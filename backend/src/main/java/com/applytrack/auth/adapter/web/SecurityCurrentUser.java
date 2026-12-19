package com.applytrack.auth.adapter.web;
import com.applytrack.auth.application.port.in.CurrentUser;
import java.util.UUID;
import org.springframework.stereotype.Component;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
@Component
public class SecurityCurrentUser implements CurrentUser {
    public UUID requireUserId() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || !(auth.getPrincipal() instanceof LinkedOidcUser linked))
            throw new AuthenticationCredentialsNotFoundException("Linked authentication required");
        return linked.userId();
    }
}
