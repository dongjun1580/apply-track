package com.applytrack.auth.adapter.web;

import org.junit.jupiter.api.Test;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.test.context.web.WebAppConfiguration;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringJUnitConfig(AuthenticationSecurityTests.Config.class)
@WebAppConfiguration
class AuthenticationSecurityTests {
    @Configuration
    @EnableWebMvc
    @EnableWebSecurity
    @Import({AuthenticationConfiguration.class, AuthenticationController.class})
    static class Config {
        @org.springframework.context.annotation.Bean
        com.applytrack.auth.application.port.out.IdentityStore identityStore() {
            return (provider, subject) -> java.util.UUID.fromString("00000000-0000-0000-0000-000000000001");
        }
    }

    @Autowired WebApplicationContext context;

    @Test void missingConfigurationDoesNotEnableGoogleAndCsrfIsAvailable() throws Exception {
        var mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        mvc.perform(get("/api/auth/status")).andExpect(status().isOk())
            .andExpect(jsonPath("$.googleConfigured").value(false));
        mvc.perform(get("/api/auth/csrf")).andExpect(status().isOk())
            .andExpect(jsonPath("$.headerName").value("X-CSRF-TOKEN"))
            .andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test void unauthenticatedPrivateDataIsRejectedAndLogoutRequiresCsrf() throws Exception {
        var mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        mvc.perform(get("/api/auth/session")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/applications")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/auth/logout")).andExpect(status().isForbidden());
        mvc.perform(post("/api/auth/logout").with(csrf())).andExpect(status().isNoContent());
        mvc.perform(post("/api/job-extractions")).andExpect(status().isForbidden());
    }

    @Test void linkedSessionExposesInternalUuidInsteadOfGoogleSubject() throws Exception {
        var mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        var now = java.time.Instant.now();
        var token = new org.springframework.security.oauth2.core.oidc.OidcIdToken("synthetic", now, now.plusSeconds(60), java.util.Map.of("sub", "synthetic-google-sub", "name", "Test User"));
        var delegate = new org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser(java.util.List.of(new org.springframework.security.core.authority.SimpleGrantedAuthority("ROLE_USER")), token);
        var id = java.util.UUID.randomUUID();
        var linked = new LinkedOidcUser(id, delegate);
        mvc.perform(get("/api/auth/session").with(org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.oidcLogin().oidcUser(linked)))
            .andExpect(status().isOk()).andExpect(jsonPath("$.userId").value(id.toString()))
            .andExpect(jsonPath("$.displayName").value("Test User"));
    }

    @Test void configuredGoogleUsesStandardAuthorizationCodeFlowWithoutGmailScope() throws Exception {
        try (var configured = new org.springframework.web.context.support.AnnotationConfigWebApplicationContext()) {
            configured.setServletContext(new org.springframework.mock.web.MockServletContext());
            configured.getEnvironment().getPropertySources().addFirst(new org.springframework.core.env.MapPropertySource(
                    "test", java.util.Map.of("applytrack.google.client-id", "synthetic-client",
                    "applytrack.google.client-secret", "synthetic-secret")));
            configured.register(Config.class);
            configured.refresh();
            var mvc = MockMvcBuilders.webAppContextSetup(configured).apply(springSecurity()).build();
            mvc.perform(get("/api/auth/status")).andExpect(jsonPath("$.googleConfigured").value(true));
            mvc.perform(get("/oauth2/authorization/google"))
                .andExpect(status().is3xxRedirection())
                .andExpect(header().string("Location", org.hamcrest.Matchers.startsWith("https://accounts.google.com/")))
                .andExpect(header().string("Location", org.hamcrest.Matchers.containsString("response_type=code")))
                .andExpect(header().string("Location", org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("gmail"))));
        }
    }
}
