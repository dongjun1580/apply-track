package com.applytrack.gmail.adapter;

import com.applytrack.gmail.application.GmailConsent.*;
import java.util.Set;
import org.springframework.security.config.oauth2.client.CommonOAuth2Provider;
import org.springframework.security.crypto.keygen.Base64StringKeyGenerator;
import org.springframework.security.oauth2.client.endpoint.OAuth2AccessTokenResponseClient;
import org.springframework.security.oauth2.client.endpoint.OAuth2AuthorizationCodeGrantRequest;
import org.springframework.security.oauth2.client.registration.ClientRegistration;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestCustomizers;
import org.springframework.security.oauth2.core.OAuth2AccessToken;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationExchange;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationRequest;
import org.springframework.security.oauth2.core.endpoint.OAuth2AuthorizationResponse;

final class GoogleConsentClient implements Provider {
    static final String SCOPE = "https://www.googleapis.com/auth/gmail.readonly";
    private final ClientRegistration registration;
    private final OAuth2AccessTokenResponseClient<OAuth2AuthorizationCodeGrantRequest> client;
    private final Base64StringKeyGenerator state = new Base64StringKeyGenerator(java.util.Base64.getUrlEncoder().withoutPadding(), 32);

    GoogleConsentClient(boolean enabled, String id, String secret, String callback,
            OAuth2AccessTokenResponseClient<OAuth2AuthorizationCodeGrantRequest> client) {
        this.client = client;
        registration = enabled && !id.isBlank() && !secret.isBlank() && !callback.isBlank()
                ? CommonOAuth2Provider.GOOGLE.getBuilder("gmail").clientId(id).clientSecret(secret)
                    .authorizationUri("https://accounts.google.com/o/oauth2/v2/auth")
                    .scope(SCOPE).redirectUri(callback).build() : null;
    }

    public boolean enabled() { return registration != null; }

    public Pending begin() {
        var builder = OAuth2AuthorizationRequest.authorizationCode()
                .authorizationUri(registration.getProviderDetails().getAuthorizationUri())
                .clientId(registration.getClientId()).redirectUri(registration.getRedirectUri())
                .scopes(Set.of(SCOPE)).state(state.generateKey());
        OAuth2AuthorizationRequestCustomizers.withPkce().accept(builder);
        var request = builder.build();
        return new Pending() {
            public String url() { return request.getAuthorizationRequestUri(); }
            public String state() { return request.getState(); }
            public Access exchange(String code) {
                var response = OAuth2AuthorizationResponse.success(code).state(state())
                        .redirectUri(request.getRedirectUri()).build();
                var grant = new OAuth2AuthorizationCodeGrantRequest(registration,
                        new OAuth2AuthorizationExchange(request, response));
                OAuth2AccessToken token = client.getTokenResponse(grant).getAccessToken();
                if (!token.getScopes().equals(Set.of(SCOPE)) || token.getExpiresAt() == null
                        || !OAuth2AccessToken.TokenType.BEARER.equals(token.getTokenType())) return null;
                return new GoogleAccess(token);
            }
        };
    }
}
