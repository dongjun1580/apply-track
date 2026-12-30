package com.applytrack.maildemo.adapter;

import com.applytrack.auth.adapter.web.LinkedOidcUser;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import static org.hamcrest.Matchers.nullValue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class MailDemoHttpTests {
    private static final String ROOT = "/api/mail-demo";
    @Autowired WebApplicationContext context;
    private MockMvc mvc;
    private final RequestPostProcessor owner = linkedUser();

    @BeforeEach
    void prepare() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @Test
    void requiresLoginAndCsrfAndNeverSharesInboxes() throws Exception {
        mvc.perform(get(ROOT)).andExpect(status().isUnauthorized());
        mvc.perform(post(ROOT + "/connect").with(owner)).andExpect(status().isForbidden());
        change("/sync").andExpect(status().isConflict());
        change("/connect").andExpect(status().isOk());
        var other = linkedUser();
        mvc.perform(get(ROOT).with(other)).andExpect(status().isOk())
                .andExpect(jsonPath("$.connected").value(false))
                .andExpect(jsonPath("$.messages").isEmpty());
        mvc.perform(post(ROOT + "/messages/1/review").with(other).with(csrf()))
                .andExpect(status().isNotFound());
        mvc.perform(get(ROOT).with(owner)).andExpect(jsonPath("$.messages[0].status").value("PENDING"));
        change("/disconnect").andExpect(status().isOk());
    }

    @Test
    void connectsAndPreservesSuccessAndDecisionsThroughFailureAndRetry() throws Exception {
        var response = change("/connect").andExpect(status().isOk())
                .andExpect(jsonPath("$.connected").value(true))
                .andExpect(jsonPath("$.lastSuccessAt").isString())
                .andExpect(jsonPath("$.messages.length()").value(4))
                .andExpect(jsonPath("$.messages[0].result").value("PASSED"))
                .andExpect(jsonPath("$.messages[1].result").value("FAILED"))
                .andExpect(jsonPath("$.messages[2].result").value("LOOKUP"))
                .andExpect(jsonPath("$.messages[3].result").value("UNKNOWN"))
                .andReturn().getResponse().getContentAsString();
        String lastSuccess = com.jayway.jsonpath.JsonPath.read(response, "$.lastSuccessAt");
        Instant.parse(lastSuccess);
        change("/messages/1/review").andExpect(status().isOk());
        change("/messages/1/review").andExpect(status().isOk());
        change("/messages/1/ignore").andExpect(status().isConflict());
        change("/messages/2/ignore").andExpect(status().isOk());
        change("/messages/missing/review").andExpect(status().isNotFound());
        change("/fail").andExpect(status().isOk())
                .andExpect(jsonPath("$.failed").value(true))
                .andExpect(jsonPath("$.lastSuccessAt").value(lastSuccess))
                .andExpect(jsonPath("$.messages.length()").value(4));
        change("/sync").andExpect(status().isOk())
                .andExpect(jsonPath("$.failed").value(false))
                .andExpect(jsonPath("$.messages.length()").value(4))
                .andExpect(jsonPath("$.messages[0].status").value("REVIEWED"))
                .andExpect(jsonPath("$.messages[1].status").value("IGNORED"));
        change("/disconnect").andExpect(status().isOk())
                .andExpect(jsonPath("$.lastSuccessAt").value(nullValue()))
                .andExpect(jsonPath("$.connected").value(false))
                .andExpect(jsonPath("$.messages").isEmpty());
        change("/fail").andExpect(status().isConflict());
        change("/connect").andExpect(jsonPath("$.messages[0].status").value("PENDING"));
        change("/disconnect").andExpect(status().isOk());
    }

    private ResultActions change(String path) throws Exception {
        return mvc.perform(post(ROOT + path).with(owner).with(csrf()));
    }

    private static RequestPostProcessor linkedUser() {
        UUID id = UUID.randomUUID();
        var token = new OidcIdToken("synthetic-token", Instant.now(), Instant.now().plusSeconds(60),
                Map.of("sub", id.toString()));
        var user = new LinkedOidcUser(id, new DefaultOidcUser(List.of(), token));
        return SecurityMockMvcRequestPostProcessors.authentication(
                new OAuth2AuthenticationToken(user, user.getAuthorities(), "google"));
    }
}
