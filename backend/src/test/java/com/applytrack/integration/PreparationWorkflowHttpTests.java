package com.applytrack.integration;

import com.applytrack.auth.adapter.web.LinkedOidcUser;
import com.applytrack.auth.application.port.in.LinkExternalIdentity;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
class PreparationWorkflowHttpTests {
    @Autowired WebApplicationContext context;
    @Autowired LinkExternalIdentity identities;
    @Autowired JdbcTemplate jdbc;
    private MockMvc mvc;
    private final List<UUID> users = new ArrayList<>();
    private final JsonMapper json = JsonMapper.builder().build();

    @BeforeEach void setup() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }
    @AfterEach void cleanupOnlyOwnFixtures() {
        for (UUID owner : users) {
            jdbc.update("delete from question_capture where owner_id=?", owner);
            jdbc.update("delete from question where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from external_identity where user_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }
    private RequestPostProcessor user() {
        String subject = "preparation-http-" + UUID.randomUUID();
        UUID id = identities.link("google", subject);
        users.add(id);
        var token = new OidcIdToken("synthetic", Instant.now(), Instant.now().plusSeconds(60), Map.of("sub", subject));
        var principal = new LinkedOidcUser(id, new DefaultOidcUser(List.of(), token));
        return authentication(new OAuth2AuthenticationToken(principal, principal.getAuthorities(), "google"));
    }
    private String application(RequestPostProcessor user) throws Exception {
        var saved = mvc.perform(post("/api/applications").with(user).with(csrf()).contentType("application/json")
                .content(json.writeValueAsString(Map.of("requestId", UUID.randomUUID(), "companyName", "Example",
                        "postingTitle", "Engineer", "deadline", Map.of("kind", "UNKNOWN")))))
                .andExpect(status().isCreated()).andReturn().getResponse();
        return json.readTree(saved.getContentAsString()).path("id").asText();
    }
    private Map<String, Object> question(UUID id, String prompt, boolean confirmed) {
        return Map.of("id", id, "prompt", prompt, "limitValue", 1000, "limitUnit", "CHARACTERS",
                "spacePolicy", "UNKNOWN", "confirmed", confirmed);
    }
    private String body(long revision, List<Map<String, Object>> questions) {
        return json.writeValueAsString(Map.of("revision", revision, "questions", questions));
    }

    @Test void questionConfirmationAndRetryPreserveIdentityAndSubmissionRecords() throws Exception {
        var owner = user();
        String app = application(owner);
        String path = "/api/applications/" + app + "/preparation";
        UUID questionId = UUID.randomUUID();
        var draft = List.of(question(questionId, "  지원 동기를 적어 주세요.  ", false));
        mvc.perform(get(path).with(owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(0))
                .andExpect(jsonPath("$.automaticExtractionAvailable").value(false))
                .andExpect(jsonPath("$.questions").isEmpty());
        mvc.perform(put(path + "/questions").with(owner).with(csrf()).contentType("application/json").content(body(0, draft)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(1))
                .andExpect(jsonPath("$.questions[0].id").value(questionId.toString()))
                .andExpect(jsonPath("$.questions[0].prompt").value("지원 동기를 적어 주세요."));
        mvc.perform(put(path + "/questions").with(owner).with(csrf()).contentType("application/json").content(body(0, draft)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(1));
        var confirmed = List.of(question(questionId, "지원 동기를 적어 주세요.", true));
        mvc.perform(put(path + "/questions").with(owner).with(csrf()).contentType("application/json").content(body(1, confirmed)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(2))
                .andExpect(jsonPath("$.questions[0].confirmed").value(true));
        mvc.perform(get("/api/applications/" + app).with(owner)).andExpect(jsonPath("$.revision").value(0))
                .andExpect(jsonPath("$.submissionStatus").value("PREPARING"));
        mvc.perform(post("/api/applications/" + app + "/submission").with(owner).with(csrf()).contentType("application/json")
                .content(json.writeValueAsString(Map.of("revision", 0, "submittedOn", LocalDate.now(ZoneId.of("Asia/Seoul")).toString()))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(1));
        mvc.perform(put(path + "/questions").with(owner).with(csrf()).contentType("application/json").content(body(1, confirmed)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(2))
                .andExpect(jsonPath("$.submissionStatus").value("SUBMITTED"));
        mvc.perform(put(path + "/questions").with(owner).with(csrf()).contentType("application/json").content(body(2, draft)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("PREPARATION_CLOSED"));
        mvc.perform(get("/api/applications/" + app).with(owner)).andExpect(jsonPath("$.revision").value(1))
                .andExpect(jsonPath("$.submittedPosting.postingTitle").value("Engineer"));
    }

    @Test void wrongOwnerCsrfInvalidInputsAndForeignQuestionIdsCannotOverwritePreparation() throws Exception {
        var owner = user();
        var stranger = user();
        String app = application(owner);
        String second = application(owner);
        String path = "/api/applications/" + app + "/preparation";
        UUID id = UUID.randomUUID();
        var input = body(0, List.of(question(id, "첫 문항", false)));
        mvc.perform(put(path + "/questions").with(owner).contentType("application/json").content(input)).andExpect(status().isForbidden());
        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        mvc.perform(get(path).with(stranger)).andExpect(status().isNotFound());
        mvc.perform(put(path + "/questions").with(stranger).with(csrf()).contentType("application/json").content(input)).andExpect(status().isNotFound());
        mvc.perform(put(path + "/questions").with(owner).with(csrf()).contentType("application/json").content(input)).andExpect(status().isOk());
        mvc.perform(put("/api/applications/" + second + "/preparation/questions").with(owner).with(csrf())
                .contentType("application/json").content(input)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PREPARATION"));
        var invalid = "{\"revision\":1,\"questions\":[{\"id\":\"" + id
                + "\",\"prompt\":\"missing confirmation\",\"limitUnit\":\"UNKNOWN\",\"spacePolicy\":\"UNKNOWN\"}]}";
        mvc.perform(put(path + "/questions").with(owner).with(csrf()).contentType("application/json").content(invalid))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PREPARATION"));
        mvc.perform(put(path + "/questions").with(owner).with(csrf()).contentType("application/json")
                .content(body(0, List.of(question(id, "stale edit", false)))))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("REVISION_CONFLICT"));
        mvc.perform(get(path).with(owner)).andExpect(jsonPath("$.revision").value(1))
                .andExpect(jsonPath("$.questions[0].prompt").value("첫 문항"));
        assertThat(jdbc.queryForObject("select count(*) from question where id=?", Integer.class, id)).isEqualTo(1);
    }
}
