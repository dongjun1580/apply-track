package com.applytrack.gmail.adapter;

import com.applytrack.auth.application.port.in.CurrentUser;
import com.applytrack.gmail.application.GmailConsentService;
import com.jayway.jsonpath.JsonPath;
import java.time.Clock;
import java.time.Instant;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.oauth2.core.OAuth2AccessToken;
import org.springframework.security.oauth2.core.endpoint.OAuth2AccessTokenResponse;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import org.springframework.web.util.UriComponentsBuilder;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = "GMAIL_CONSENT_ENABLED=false")
class GmailConsentTests {
    private static final String ROOT = "/api/gmail";
    private static final String RETURN = "http://localhost:3000/gmail?result=";
    private final MockHttpSession session = new MockHttpSession();
    private UUID owner = UUID.randomUUID();
    private final AtomicInteger calls = new AtomicInteger();
    private final Clock clock = org.mockito.Mockito.mock(Clock.class);
    private final Instant now = Instant.parse("2000-01-01T00:00:00Z");

    @Test
    void anonymousStatusAndCallback(@Autowired WebApplicationContext context) throws Exception {
        var mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
        mvc.perform(get(ROOT + "/status")).andExpect(status().isUnauthorized());
        mvc.perform(get(ROOT + "/auto")).andExpect(status().isUnauthorized());
        mvc.perform(post(ROOT + "/auto/enable")).andExpect(status().isForbidden());
        mvc.perform(post(ROOT + "/auto/disable")).andExpect(status().isForbidden());
        mvc.perform(post(ROOT + "/connect")).andExpect(status().isForbidden());
        mvc.perform(get(ROOT + "/callback?code=hidden")).andExpect(status().isSeeOther())
                .andExpect(header().string("Referrer-Policy", "no-referrer"))
                .andExpect(redirectedUrl(RETURN + "failed"));
    }

    private MockMvc synthetic(boolean enabled) {
        org.mockito.Mockito.when(clock.instant()).thenReturn(now);
        var provider = new GoogleConsentClient(enabled, "synthetic", "private-value",
                "http://localhost:8080/api/gmail/callback", grant -> {
            calls.incrementAndGet();
            assertNotNull(grant.getAuthorizationExchange().getAuthorizationRequest().getAttribute("code_verifier"));
            var code = grant.getAuthorizationExchange().getAuthorizationResponse().getCode();
            if ("error".equals(code)) throw new IllegalStateException("hidden");
            return OAuth2AccessTokenResponse.withToken("hidden").tokenType(OAuth2AccessToken.TokenType.BEARER)
                    .expiresIn(3600).scopes(Set.of("ok".equals(code) ? GoogleConsentClient.SCOPE : "email")).build();
        });
        CurrentUser user = () -> owner;
        return MockMvcBuilders.standaloneSetup(new GmailController(new GmailConsentService(clock, provider),
                user, "http://localhost:3000")).build();
    }

    private String begin(MockMvc mvc) throws Exception {
        String response = mvc.perform(post(ROOT + "/connect").session(session)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertFalse(response.contains("private-value"));
        assertFalse(response.contains("code_verifier"));
        String url = JsonPath.read(response, "$.authorizationUrl");
        assertTrue(url.startsWith("https://accounts.google.com/o/oauth2/v2/auth?"));
        var params = UriComponentsBuilder.fromUriString(url).build(true).getQueryParams();
        assertEquals("S256", params.getFirst("code_challenge_method"));
        assertNotNull(params.getFirst("code_challenge"));
        assertEquals(GoogleConsentClient.SCOPE, java.net.URLDecoder.decode(params.getFirst("scope"),
                java.nio.charset.StandardCharsets.UTF_8));
        return params.getFirst("state");
    }

    private void finish(MockMvc mvc, MockHttpSession browser, String state, String code, String expected) throws Exception {
        mvc.perform(get(ROOT + "/callback").session(browser).param("state", state).param("code", code))
                .andExpect(status().isSeeOther()).andExpect(redirectedUrl(RETURN + expected));
    }

    @Test
    void disabledAndDeniedAreNotConnectedAndRetryUsesFreshState() throws Exception {
        var disabled = synthetic(false);
        disabled.perform(post(ROOT + "/connect")).andExpect(status().isConflict());
        var mvc = synthetic(true);
        String state = begin(mvc);
        mvc.perform(get(ROOT + "/callback").session(session).param("state", state).param("error", "access_denied"))
                .andExpect(redirectedUrl(RETURN + "cancelled"));
        finish(mvc, session, state, "ok", "failed");
        assertEquals(0, calls.get());
        finish(mvc, session, begin(mvc), "wrong-scope", "failed");
        finish(mvc, session, begin(mvc), "error", "failed");
        mvc.perform(get(ROOT + "/status")).andExpect(jsonPath("$.connected").value(false));
    }

    @Test
    void ownerAndSessionBoundSingleUseSuccessAndDisconnect() throws Exception {
        var mvc = synthetic(true);
        String state = begin(mvc);
        finish(mvc, new MockHttpSession(), state, "ok", "failed");
        var original = owner;
        owner = UUID.randomUUID();
        finish(mvc, session, state, "ok", "failed");
        owner = original;
        finish(mvc, session, "wrong", "ok", "failed");
        finish(mvc, session, state, "ok", "connected");
        finish(mvc, session, state, "ok", "failed");
        assertEquals(1, calls.get());
        mvc.perform(get(ROOT + "/status")).andExpect(jsonPath("$.connected").value(true))
                .andExpect(jsonPath("$.expiresAt").isString());
        mvc.perform(post(ROOT + "/disconnect")).andExpect(jsonPath("$.connected").value(false))
                .andExpect(jsonPath("$.expiresAt").value(org.hamcrest.Matchers.nullValue()));
        state = begin(mvc);
        org.mockito.Mockito.when(clock.instant()).thenReturn(now.plusSeconds(300));
        finish(mvc, session, state, "ok", "failed");
        assertEquals(1, calls.get());
    }
}
