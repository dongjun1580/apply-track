package com.applytrack.auth.adapter.web;
import java.util.*;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.oauth2.core.oidc.*;
import org.springframework.security.oauth2.core.oidc.user.OidcUser;
public record LinkedOidcUser(UUID userId, OidcUser delegate) implements OidcUser {
    public Map<String,Object> getClaims() { return delegate.getClaims(); }
    public OidcUserInfo getUserInfo() { return delegate.getUserInfo(); }
    public OidcIdToken getIdToken() { return delegate.getIdToken(); }
    public Map<String,Object> getAttributes() { return delegate.getAttributes(); }
    public Collection<? extends GrantedAuthority> getAuthorities() { return delegate.getAuthorities(); }
    public String getName() { return delegate.getName(); }
}
