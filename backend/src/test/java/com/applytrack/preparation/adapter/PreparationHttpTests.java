package com.applytrack.preparation.adapter;

import com.applytrack.auth.adapter.web.LinkedOidcUser;
import com.applytrack.auth.application.port.in.LinkExternalIdentity;
import com.applytrack.preparation.domain.CaptureImageMedia;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class PreparationHttpTests {
    private static final String SHA256 = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

    @Autowired WebApplicationContext context;
    @Autowired LinkExternalIdentity identities;
    @Autowired JdbcTemplate jdbc;
    private MockMvc mvc;
    private final List<UUID> testUsers = new ArrayList<>();

    @BeforeEach
    void prepare() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @AfterEach
    void cleanup() {
        for (UUID owner : testUsers) {
            jdbc.update("delete from question_capture where owner_id=?", owner);
            jdbc.update("delete from question where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from file_asset where owner_id=?", owner);
            jdbc.update("delete from external_identity where user_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void missingBooleanInvalidEnumAndUnauthenticatedWritesAreRejected() throws Exception {
        var user = linkedUser();
        UUID owner = testUsers.getLast();
        UUID application = preparingApplication(owner);
        UUID file = readyFile(owner, "capture.png", CaptureImageMedia.PNG);
        UUID questionId = UUID.randomUUID();

        mvc.perform(get("/api/applications/" + application + "/preparation"))
                .andExpect(status().isUnauthorized());

        mvc.perform(get("/api/applications/" + application + "/preparation").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(0))
                .andExpect(jsonPath("$.automaticExtractionAvailable").value(false))
                .andExpect(jsonPath("$.captures").isEmpty())
                .andExpect(jsonPath("$.questions").isEmpty());

        mvc.perform(post("/api/applications/" + application + "/preparation/captures")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","fileId":"%s","revision":0}
                                """.formatted(UUID.randomUUID(), file)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.captureId").isNotEmpty())
                .andExpect(jsonPath("$.preparation.revision").value(1))
                .andExpect(jsonPath("$.preparation.captures[0].file.mediaType").value(CaptureImageMedia.PNG));

        mvc.perform(put("/api/applications/" + application + "/preparation/questions")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":1,"questions":[{"id":"%s","prompt":"문항","limitValue":null,
                                "limitUnit":"UNKNOWN","spacePolicy":"UNKNOWN"}]}
                                """.formatted(questionId)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PREPARATION"));

        mvc.perform(put("/api/applications/" + application + "/preparation/questions")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":1,"questions":[{"id":"%s","prompt":"문항","limitValue":null,
                                "limitUnit":"UNKNOWN","spacePolicy":"UNKNOWN","confirmed":null}]}
                                """.formatted(questionId)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PREPARATION"));

        mvc.perform(put("/api/applications/" + application + "/preparation/questions")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":1,"questions":[{"id":"%s","prompt":"문항","limitValue":null,
                                "limitUnit":"characters","spacePolicy":"UNKNOWN","confirmed":false}]}
                                """.formatted(questionId)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PREPARATION"));

        mvc.perform(put("/api/applications/" + application + "/preparation/questions")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":1,"questions":[
                                  {"id":"%s","prompt":"문항","limitValue":null,"limitUnit":"UNKNOWN","spacePolicy":"UNKNOWN","confirmed":false},
                                  {"id":"%s","prompt":"다른 문항","limitValue":null,"limitUnit":"UNKNOWN","spacePolicy":"UNKNOWN","confirmed":true}
                                ]}
                                """.formatted(questionId, questionId)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PREPARATION"));

        mvc.perform(delete("/api/applications/" + application + "/preparation/captures/" + UUID.randomUUID())
                        .with(user).with(csrf()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PREPARATION"));
    }

    private RequestPostProcessor linkedUser() {
        String subject = "prep-http-" + UUID.randomUUID();
        UUID id = identities.link("google", subject);
        testUsers.add(id);
        var token = new OidcIdToken("synthetic-test-token", Instant.now(), Instant.now().plusSeconds(60),
                Map.of("sub", subject, "name", "Test User"));
        var verified = new DefaultOidcUser(List.of(), token);
        var user = new LinkedOidcUser(id, verified);
        return SecurityMockMvcRequestPostProcessors.authentication(
                new OAuth2AuthenticationToken(user, user.getAuthorities(), "google"));
    }

    private UUID readyFile(UUID owner, String name, String mediaType) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into file_asset(id, owner_id, request_id, original_name, storage_key, status,
                    size_bytes, media_type, sha256, ready_at)
                values (?, ?, ?, ?, ?, 'READY', 128, ?, ?, current_timestamp)
                """, id, owner, UUID.randomUUID(), name, "store-" + id, mediaType, SHA256);
        return id;
    }

    private UUID preparingApplication(UUID owner) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into job_application(id, owner_id, request_id, company_name, posting_title, deadline_kind, submission_status)
                values (?, ?, ?, 'Example', 'Backend', 'UNKNOWN', 'PREPARING')
                """, id, owner, UUID.randomUUID());
        return id;
    }
}
