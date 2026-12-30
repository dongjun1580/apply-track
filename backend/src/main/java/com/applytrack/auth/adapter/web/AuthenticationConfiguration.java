package com.applytrack.auth.adapter.web;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Conditional;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.oauth2.client.registration.ClientRegistrationRepository;
import org.springframework.security.oauth2.client.registration.InMemoryClientRegistrationRepository;
import org.springframework.security.config.oauth2.client.CommonOAuth2Provider;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
public class AuthenticationConfiguration {
    @Bean
    com.applytrack.auth.application.port.in.LinkExternalIdentity identityLink(com.applytrack.auth.application.port.out.IdentityStore store) {
        return new com.applytrack.auth.application.IdentityLinkService(store);
    }

    @Bean
    @Conditional(GoogleConfigured.class)
    ClientRegistrationRepository googleRegistration(
            @Value("${applytrack.google.client-id:}") String id,
            @Value("${applytrack.google.client-secret:}") String secret,
            @Value("${applytrack.google.redirect-uri:http://localhost:8080/login/oauth2/code/google}") String callback) {
        return new InMemoryClientRegistrationRepository(CommonOAuth2Provider.GOOGLE.getBuilder("google")
                .clientId(id).clientSecret(secret).scope("openid", "email", "profile")
                .redirectUri(callback).build());
    }

    @Bean
    SecurityFilterChain security(HttpSecurity http, ObjectProvider<ClientRegistrationRepository> registrations,
            @Value("${applytrack.frontend-url:http://localhost:3000}") String frontend) throws Exception {
        http.authorizeHttpRequests(auth -> auth
                .requestMatchers("/actuator/health/**", "/api/auth/csrf", "/api/auth/status", "/error").permitAll()
                .requestMatchers(org.springframework.http.HttpMethod.GET, "/api/gmail/callback").permitAll()
                .requestMatchers(org.springframework.http.HttpMethod.POST, "/api/job-extractions").permitAll()
                .anyRequest().authenticated())
            .requestCache(cache -> cache.disable())
            .exceptionHandling(errors -> errors.authenticationEntryPoint((request, response, exception) -> {
                response.setStatus(401);
                response.setCharacterEncoding("UTF-8");
                response.setContentType("application/problem+json");
                response.getWriter().write("{\"status\":401,\"code\":\"AUTHENTICATION_REQUIRED\",\"detail\":\"로그인이 필요합니다.\"}");
            }).accessDeniedHandler((request, response, exception) -> {
                response.setStatus(403);
                response.setCharacterEncoding("UTF-8");
                response.setContentType("application/problem+json");
                response.getWriter().write("{\"status\":403,\"code\":\"CSRF_INVALID\",\"detail\":\"요청을 다시 확인해 주세요.\"}");
            }))
            .logout(logout -> logout.logoutUrl("/api/auth/logout")
                .logoutSuccessHandler((request, response, authentication) -> response.setStatus(204)));
        if (registrations.getIfAvailable() != null) {
            http.oauth2Login(login -> login.userInfoEndpoint(info -> info.oidcUserService(request -> {
                var verified = new org.springframework.security.oauth2.client.oidc.userinfo.OidcUserService().loadUser(request);
                var linker = http.getSharedObject(org.springframework.context.ApplicationContext.class).getBean(com.applytrack.auth.application.port.in.LinkExternalIdentity.class);
                try {
                    return new LinkedOidcUser(linker.link("google", verified.getSubject()), verified);
                } catch (RuntimeException failure) {
                    throw new org.springframework.security.oauth2.core.OAuth2AuthenticationException(
                        new org.springframework.security.oauth2.core.OAuth2Error("account_link_failed"));
                }
            })).defaultSuccessUrl(frontend + "/applications/new", true)
                    .failureUrl(frontend + "/applications/new?login=failed"));
        }
        return http.build();
    }

    static class GoogleConfigured implements org.springframework.context.annotation.Condition {
        @Override public boolean matches(org.springframework.context.annotation.ConditionContext context,
                org.springframework.core.type.AnnotatedTypeMetadata metadata) {
            return !context.getEnvironment().getProperty("applytrack.google.client-id", "").isBlank()
                    && !context.getEnvironment().getProperty("applytrack.google.client-secret", "").isBlank();
        }
    }
}
