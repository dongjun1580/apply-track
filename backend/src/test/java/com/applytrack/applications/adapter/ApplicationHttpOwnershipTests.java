package com.applytrack.applications.adapter;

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
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class ApplicationHttpOwnershipTests {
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
    void removeOnlyThisTestsFixtures() {
        for (UUID id : testUsers) {
            jdbc.update("delete from job_application where owner_id=?", id);
            jdbc.update("delete from external_identity where user_id=?", id);
            jdbc.update("delete from app_user where id=?", id);
        }
    }

    private RequestPostProcessor linkedUser() {
        String subject = "http-test-" + UUID.randomUUID();
        UUID id = identities.link("google", subject);
        testUsers.add(id);
        // Only the test request supplies a synthetic, already-verified principal.
        // Production still requires Spring Security's complete Google OIDC flow.
        var token = new OidcIdToken("synthetic-test-token", Instant.now(), Instant.now().plusSeconds(60),
                Map.of("sub", subject, "name", "Test User"));
        var verified = new DefaultOidcUser(List.of(), token);
        var user = new LinkedOidcUser(id, verified);
        return SecurityMockMvcRequestPostProcessors.authentication(
                new OAuth2AuthenticationToken(user, user.getAuthorities(), "google"));
    }

    private String input(UUID request, String title) {
        return """
                {"requestId":"%s","companyName":"Example","postingTitle":"%s",
                 "jobDescription":"Test job description",
                 "deadline":{"kind":"DATE_TIME","closesAt":"2027-01-15T18:00:00+09:00"}}
                """.formatted(request, title);
    }

    private String register(RequestPostProcessor user) throws Exception {
        String saved = mvc.perform(post("/api/applications").with(user).with(csrf())
                .contentType("application/json").content(input(UUID.randomUUID(), "Engineer")))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return JsonMapper.builder().build().readTree(saved).path("id").asText();
    }

    private String submission(LocalDate date, long revision) {
        return "{\"submittedOn\":\"" + date + "\",\"revision\":" + revision + "}";
    }

    @Test
    void actualSubmissionIsExplicitAndIdempotentAndRetainsItsPosting() throws Exception {
        var user = linkedUser();
        String id = register(user);
        String path = "/api/applications/" + id + "/submission";
        LocalDate today = LocalDate.now(ZoneId.of("Asia/Seoul"));
        var response = mvc.perform(post(path).with(user).with(csrf()).contentType("application/json")
                .content(submission(today, 0))).andExpect(status().isOk())
                .andExpect(jsonPath("$.submissionStatus").value("SUBMITTED"))
                .andExpect(jsonPath("$.submittedOn").value(today.toString()))
                .andExpect(jsonPath("$.revision").value(1))
                .andExpect(jsonPath("$.submittedPosting.postingTitle").value("Engineer"))
                .andReturn().getResponse().getContentAsString();
        String updatedAt = JsonMapper.builder().build().readTree(response).path("updatedAt").asText();
        mvc.perform(post(path).with(user).with(csrf()).contentType("application/json")
                .content(submission(today, 0))).andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(1))
                .andExpect(jsonPath("$.updatedAt").value(updatedAt));
        mvc.perform(post(path).with(user).with(csrf()).contentType("application/json")
                .content(submission(today.minusDays(1), 1))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SUBMISSION_CONFLICT"));
        jdbc.update("update job_application set posting_title=?, revision=revision+1 where id=?", "Current edit", UUID.fromString(id));
        mvc.perform(post(path).with(user).with(csrf()).contentType("application/json")
                .content(submission(today, 0))).andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(2))
                .andExpect(jsonPath("$.postingTitle").value("Current edit"))
                .andExpect(jsonPath("$.submittedPosting.postingTitle").value("Engineer"));
        mvc.perform(get("/api/applications").with(user)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].submittedOn").value(today.toString()))
                .andExpect(jsonPath("$.items[0].submittedPosting").doesNotExist());
    }

    @Test
    void confirmingSubmissionChecksAuthenticationOwnershipCsrfAndTrash() throws Exception {
        var user = linkedUser();
        var other = linkedUser();
        String id = register(user);
        String path = "/api/applications/" + id + "/submission";
        String body = submission(LocalDate.now(ZoneId.of("Asia/Seoul")), 0);
        mvc.perform(post(path).with(csrf()).contentType("application/json").content(body))
                .andExpect(status().isUnauthorized());
        mvc.perform(post(path).with(user).contentType("application/json").content(body))
                .andExpect(status().isForbidden());
        mvc.perform(post(path).with(other).with(csrf()).contentType("application/json").content(body))
                .andExpect(status().isNotFound());
        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", UUID.fromString(id));
        mvc.perform(post(path).with(user).with(csrf()).contentType("application/json").content(body))
                .andExpect(status().isNotFound());
    }

    @Test
    void invalidOrStaleConfirmationDoesNotChangeTheDraft() throws Exception {
        var user = linkedUser();
        String id = register(user);
        String path = "/api/applications/" + id + "/submission";
        LocalDate today = LocalDate.now(ZoneId.of("Asia/Seoul"));
        mvc.perform(post(path).with(user).with(csrf()).contentType("application/json")
                .content(submission(today, 5))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REVISION_CONFLICT"));
        mvc.perform(post(path).with(user).with(csrf()).contentType("application/json")
                .content(submission(today.plusDays(1), 0))).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SUBMISSION"));
        mvc.perform(post(path).with(user).with(csrf()).contentType("application/json")
                .content("{\"submittedOn\":\"" + today + "\"}")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SUBMISSION"));
        mvc.perform(post(path).with(user).with(csrf()).contentType("application/json")
                .content("{\"submittedOn\":\"not-a-date\",\"revision\":0}")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SUBMISSION"));
        mvc.perform(get("/api/applications/" + id).with(user)).andExpect(status().isOk())
                .andExpect(jsonPath("$.submissionStatus").value("PREPARING"))
                .andExpect(jsonPath("$.revision").value(0));
    }

    @Test
    void anonymousRequestsCannotReadOrSavePrivateApplications() throws Exception {
        mvc.perform(get("/api/applications")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/applications").with(csrf()).contentType("application/json")
                .content(input(UUID.randomUUID(), "Engineer"))).andExpect(status().isUnauthorized());
    }

    @Test
    void saveReplayAndOwnerScopedReadsUseTheServerIdentity() throws Exception {
        var firstUser = linkedUser();
        var otherUser = linkedUser();
        UUID request = UUID.randomUUID();
        var first = mvc.perform(post("/api/applications").with(firstUser).with(csrf())
                .contentType("application/json").content(input(request, "Engineer")))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.submissionStatus").value("PREPARING"))
                .andReturn().getResponse();
        String id = JsonMapper.builder().build().readTree(first.getContentAsString()).path("id").asText();
        assertThat(first.getHeader("Location")).isEqualTo("/api/applications/" + id);
        mvc.perform(get("/api/applications/" + id).with(firstUser))
                .andExpect(status().isOk()).andExpect(jsonPath("$.postingTitle").value("Engineer"))
                .andExpect(jsonPath("$.jobDescription").value("Test job description"))
                .andExpect(jsonPath("$.submittedOn").value((Object) null))
                .andExpect(jsonPath("$.submittedPosting").value((Object) null));
        mvc.perform(get("/api/applications").with(firstUser))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].jobDescription").doesNotExist())
                .andExpect(jsonPath("$.items[0].qualifications").doesNotExist())
                .andExpect(jsonPath("$.items[0].memo").doesNotExist())
                .andExpect(jsonPath("$.items[0].sourceUrl").doesNotExist())
                .andExpect(jsonPath("$.items[0].submittedPosting").doesNotExist())
                .andExpect(jsonPath("$.items[0].submittedOn").value((Object) null));
        mvc.perform(get("/api/applications/" + id).with(otherUser)).andExpect(status().isNotFound());
        mvc.perform(get("/api/applications").with(otherUser))
                .andExpect(status().isOk()).andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(post("/api/applications").with(firstUser).with(csrf()).contentType("application/json")
                .content(input(request, "Engineer"))).andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(id));
        mvc.perform(post("/api/applications").with(firstUser).with(csrf()).contentType("application/json")
                .content(input(request, "Different"))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REQUEST_CONFLICT"));
    }

    @Test
    void csrfValidationInputBoundariesAndTrashAreEnforced() throws Exception {
        var user = linkedUser();
        mvc.perform(post("/api/applications").with(user).contentType("application/json")
                .content(input(UUID.randomUUID(), "Engineer"))).andExpect(status().isForbidden());
        mvc.perform(post("/api/applications").with(user).with(csrf()).contentType("application/json")
                .content("{\"requestId\":\"" + UUID.randomUUID() + "\",\"companyName\":\" \"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/applications?page=-1").with(user)).andExpect(status().isBadRequest());
        var saved = mvc.perform(post("/api/applications").with(user).with(csrf()).contentType("application/json")
                .content(input(UUID.randomUUID(), "Trash test"))).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        UUID id = UUID.fromString(JsonMapper.builder().build().readTree(saved).path("id").asText());
        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", id);
        mvc.perform(get("/api/applications/" + id).with(user)).andExpect(status().isNotFound());
        mvc.perform(get("/api/applications").with(user)).andExpect(jsonPath("$.totalElements").value(0));
    }
}
