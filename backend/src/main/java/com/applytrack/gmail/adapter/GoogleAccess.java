package com.applytrack.gmail.adapter;

import com.applytrack.gmail.application.GmailConsent;
import java.time.Instant;
import org.springframework.security.oauth2.core.OAuth2AccessToken;

record GoogleAccess(OAuth2AccessToken token) implements GmailConsent.Access {
    @Override public Instant expiresAt() { return token.getExpiresAt(); }
    @Override public String toString() { return "GoogleAccess[redacted]"; }
}
