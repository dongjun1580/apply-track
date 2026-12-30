package com.applytrack.progress.adapter;

import com.applytrack.auth.adapter.web.LinkedOidcUser;
import com.applytrack.auth.application.port.in.LinkExternalIdentity;
import com.applytrack.gmail.application.GmailConsent;
import com.applytrack.gmail.application.GmailConsentService;
import com.applytrack.gmail.application.GmailInbox;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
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
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class ProgressHttpTests {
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
            jdbc.update("delete from application_stage where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from external_identity where user_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void progressAndStagesFollowOwnerContractWithCsrfHeaderOnDelete() throws Exception {
        var user = linkedUser();
        UUID owner = testUsers.getLast();
        UUID application = submittedApplication(owner);
        jdbc.update("update job_application set company_name=?, posting_title=? where id=?",
                "Renamed", "Different role", application);

        mvc.perform(get("/api/applications/" + application + "/progress"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/applications/" + application + "/progress").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.applicationId").value(application.toString()))
                .andExpect(jsonPath("$.submissionStatus").value("SUBMITTED"))
                .andExpect(jsonPath("$.companyName").value("Example"))
                .andExpect(jsonPath("$.postingTitle").value("Backend"))
                .andExpect(jsonPath("$.overallStatus").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.revision").value(0))
                .andExpect(jsonPath("$.updatedAt").value(org.hamcrest.Matchers.nullValue()));

        mvc.perform(put("/api/applications/" + application + "/progress")
                        .with(user)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"revision\":0,\"overallStatus\":\"FINAL_PASSED\"}"))
                .andExpect(status().isForbidden());

        mvc.perform(put("/api/applications/" + application + "/progress")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"revision\":0,\"overallStatus\":\"FINAL_PASSED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.companyName").value("Example"))
                .andExpect(jsonPath("$.postingTitle").value("Backend"))
                .andExpect(jsonPath("$.overallStatus").value("FINAL_PASSED"))
                .andExpect(jsonPath("$.revision").value(1));

        var created = mvc.perform(post("/api/applications/" + application + "/stages")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","kind":"INTERVIEW","title":"  1차 면접  ","result":"UNKNOWN"}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("1차 면접"))
                .andExpect(jsonPath("$.position").value(1))
                .andExpect(jsonPath("$.revision").value(0))
                .andExpect(jsonPath("$.hiddenAt").value(org.hamcrest.Matchers.nullValue()))
                .andReturn();
        String stageId = com.jayway.jsonpath.JsonPath.read(created.getResponse().getContentAsString(), "$.id");

        mvc.perform(get("/api/applications/" + application + "/stages").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(20))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].id").value(stageId));

        mvc.perform(put("/api/applications/" + application + "/stages/" + stageId)
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"revision\":0,\"kind\":\"INTERVIEW\",\"title\":\"1차 면접\",\"result\":\"PASSED\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.result").value("PASSED"))
                .andExpect(jsonPath("$.revision").value(1));

        mvc.perform(delete("/api/applications/" + application + "/stages/" + stageId + "?revision=1")
                        .with(user).with(csrf().asHeader()))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/applications/" + application + "/stages").with(user))
                .andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(delete("/api/applications/" + application + "/stages/" + stageId + "?revision=0")
                        .with(user).with(csrf().asHeader()))
                .andExpect(status().isNoContent());
        mvc.perform(put("/api/applications/" + application + "/stages/" + stageId)
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"revision\":0,\"kind\":\"INTERVIEW\",\"title\":\"1차 면접\",\"result\":\"FAILED\"}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("STAGE_NOT_FOUND"));
        mvc.perform(get("/api/applications/" + application + "/progress").with(user))
                .andExpect(jsonPath("$.overallStatus").value("FINAL_PASSED"));
    }

    @Test
    void preparingReadsInvalidInputsOwnershipAndReplayCodesFollowContract() throws Exception {
        var user = linkedUser();
        var other = linkedUser();
        UUID owner = testUsers.getFirst();
        UUID preparing = preparingApplication(owner);
        UUID submitted = submittedApplication(owner);
        UUID request = UUID.randomUUID();

        mvc.perform(get("/api/applications/" + preparing + "/progress").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.companyName").value("Example"))
                .andExpect(jsonPath("$.postingTitle").value("Backend"))
                .andExpect(jsonPath("$.submissionStatus").value("PREPARING"));
        mvc.perform(post("/api/applications/" + preparing + "/stages")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","kind":"TEST","title":"시험","result":"UNKNOWN"}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_SUBMITTED"));

        mvc.perform(put("/api/applications/" + submitted + "/progress")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"revision\":0,\"overallStatus\":\"final_passed\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PROGRESS"));
        mvc.perform(post("/api/applications/" + submitted + "/stages")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","kind":"interview","title":"면접","result":"UNKNOWN"}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_STAGE"));
        mvc.perform(get("/api/applications/" + submitted + "/stages?page=-1").with(user))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_STAGE"));
        mvc.perform(get("/api/applications/" + submitted + "/stages?sort=NEWEST").with(user))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_STAGE"));

        var created = mvc.perform(post("/api/applications/" + submitted + "/stages")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","kind":"TEST","title":"시험","result":"UNKNOWN"}
                                """.formatted(request)))
                .andExpect(status().isCreated())
                .andReturn();
        String stageId = com.jayway.jsonpath.JsonPath.read(created.getResponse().getContentAsString(), "$.id");
        mvc.perform(post("/api/applications/" + submitted + "/stages")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","kind":"TEST","title":"시험","result":"UNKNOWN"}
                                """.formatted(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(stageId));
        mvc.perform(post("/api/applications/" + submitted + "/stages")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","kind":"TEST","title":"다른 시험","result":"UNKNOWN"}
                                """.formatted(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REQUEST_CONFLICT"));

        mvc.perform(get("/api/applications/" + submitted + "/progress").with(other))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.companyName").doesNotExist())
                .andExpect(jsonPath("$.postingTitle").doesNotExist())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
        mvc.perform(delete("/api/applications/" + submitted + "/stages/" + stageId + "?revision=0").with(user))
                .andExpect(status().isForbidden());
        mvc.perform(delete("/api/applications/" + submitted + "/stages/" + stageId)
                        .with(user).with(csrf().asHeader()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_STAGE"));

        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", submitted);
        mvc.perform(get("/api/applications/" + submitted + "/progress").with(user))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
        mvc.perform(post("/api/applications/" + submitted + "/stages")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","kind":"TEST","title":"시험","result":"UNKNOWN"}
                                """.formatted(request)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
    }

    @MockitoBean GmailConsentService grants;
    @MockitoBean GmailInbox.Source source;

    @Test
    void companyMailRequiresExplicitStageSaveAndSurvivesGrantExpiry() throws Exception {
        var user = linkedUser();
        UUID owner = testUsers.getLast();
        UUID application = submittedApplication(owner);
        jdbc.update("update job_application set company_name=? where id=?", "After submission", application);
        var other = linkedUser();
        GmailConsent.Access access = () -> Instant.now().plusSeconds(600);
        when(grants.activeAccess(owner)).thenReturn(access);
        when(grants.activeAccess(testUsers.getLast())).thenReturn(access);
        var sample = new GmailInbox.Sample("m1", "Example", "전형에 합격하셨습니다.");
        when(source.fetchCompany(same(access), eq("Example"), any(), any()))
                .thenReturn(new GmailInbox.Page(List.of(sample), null));

        String base = "/api/applications/" + application;
        String stages = base + "/stages";
        String id = createInterview(user, stages);
        String search = "/api/gmail/company/" + application;
        mvc.perform(post(search).with(user)).andExpect(status().isForbidden());
        mvc.perform(post(search).with(other).with(csrf())).andExpect(status().isNotFound());
        var found = mvc.perform(post(search).with(user).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ids[0]").value("m1"))
                .andExpect(jsonPath("$.inbox.messages[0].applicationId").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.inbox.messages[0].snippet").doesNotExist())
                .andExpect(jsonPath("$.inbox.messages[0].result").value("PASSED")).andReturn();
        String result = com.jayway.jsonpath.JsonPath.read(found.getResponse().getContentAsString(),
                "$.inbox.messages[0].result");
        mvc.perform(post("/api/gmail/messages/m1/link/" + application).with(user).with(csrf()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.messages[0].applicationId").value(application.toString()));
        mvc.perform(get(stages).with(user)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].revision").value(0))
                .andExpect(jsonPath("$.items[0].result").value("UNKNOWN"));

        String body = interviewUpdate(result);
        mvc.perform(put(stages + "/" + id).with(user).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(body)).andExpect(status().isOk());
        mvc.perform(put(stages + "/" + id).with(user).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(body)).andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(1));
        mvc.perform(put(stages + "/" + id).with(user).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(body.replace("PASSED", "UNKNOWN"))).andExpect(status().isConflict());

        when(grants.activeAccess(owner)).thenReturn(null);
        mvc.perform(get("/api/gmail/inbox").with(user)).andExpect(status().isConflict());
        mvc.perform(get(stages).with(user)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(id))
                .andExpect(jsonPath("$.items[0].revision").value(1))
                .andExpect(jsonPath("$.items[0].result").value("PASSED"));
        mvc.perform(get(base + "/progress").with(user)).andExpect(status().isOk())
                .andExpect(jsonPath("$.overallStatus").value("IN_PROGRESS"));
    }

    @Test
    void sameCompanyApplicationsKeepMailLinksAndStageResultsSeparate() throws Exception {
        var user = linkedUser();
        UUID owner = testUsers.getLast();
        UUID first = submittedApplication(owner);
        UUID second = submittedApplication(owner, "Platform");
        String firstStages = "/api/applications/" + first + "/stages";
        String secondStages = "/api/applications/" + second + "/stages";
        String firstId = createInterview(user, firstStages);
        String secondId = createInterview(user, secondStages);

        GmailConsent.Access access = () -> Instant.now().plusSeconds(600);
        when(grants.activeAccess(owner)).thenReturn(access);
        when(source.fetchCompany(same(access), eq("Example"), any(), any()))
                .thenReturn(new GmailInbox.Page(List.of(
                        new GmailInbox.Sample("a", "Example Backend", "전형에 합격하셨습니다."),
                        new GmailInbox.Sample("b", "Example Platform", "면접 전형에 불합격하셨습니다.")), null));
        String search = "/api/gmail/company/";
        mvc.perform(post(search + first).with(user).with(csrf())).andExpect(status().isOk())
                .andExpect(jsonPath("$.ids").value(org.hamcrest.Matchers.containsInAnyOrder("a", "b")));
        linkAndSave(user, first, "a", firstStages, firstId, "PASSED");
        assertInterview(user, secondStages, secondId, "UNKNOWN", 0);

        mvc.perform(post(search + second).with(user).with(csrf())).andExpect(status().isOk())
                .andExpect(jsonPath("$.ids").value(org.hamcrest.Matchers.contains("b")));
        mvc.perform(post("/api/gmail/messages/a/link/" + second).with(user).with(csrf()))
                .andExpect(status().isConflict());
        mvc.perform(put(secondStages + "/" + firstId).with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON).content(interviewUpdate("FAILED")))
                .andExpect(status().isNotFound());
        linkAndSave(user, second, "b", secondStages, secondId, "FAILED");
        mvc.perform(post(search + first).with(user).with(csrf())).andExpect(status().isOk())
                .andExpect(jsonPath("$.ids").value(org.hamcrest.Matchers.contains("a")))
                .andExpect(jsonPath("$.inbox.messages[?(@.id == 'a')].applicationId").value(org.hamcrest.Matchers.contains(first.toString())))
                .andExpect(jsonPath("$.inbox.messages[?(@.id == 'b')].applicationId").value(org.hamcrest.Matchers.contains(second.toString())));
        assertInterview(user, firstStages, firstId, "PASSED", 1);
        assertInterview(user, secondStages, secondId, "FAILED", 1);

        String unlink = "/api/gmail/messages/a/unlink/";
        mvc.perform(post(unlink + first).with(user)).andExpect(status().isForbidden());
        mvc.perform(post(unlink + second).with(user).with(csrf())).andExpect(status().isConflict());
        mvc.perform(post(unlink + first).with(user).with(csrf())).andExpect(status().isOk())
                .andExpect(jsonPath("$.messages[?(@.id == 'a')].ignored").value(org.hamcrest.Matchers.contains(false)));
        mvc.perform(post(search + second).with(user).with(csrf())).andExpect(status().isOk())
                .andExpect(jsonPath("$.ids").value(org.hamcrest.Matchers.containsInAnyOrder("a", "b")));
        mvc.perform(post("/api/gmail/messages/a/link/" + second).with(user).with(csrf()))
                .andExpect(status().isOk());
        mvc.perform(post(unlink + first).with(user).with(csrf())).andExpect(status().isConflict());
        mvc.perform(get("/api/gmail/inbox").with(user)).andExpect(status().isOk())
                .andExpect(jsonPath("$.messages[?(@.id == 'a')].applicationId")
                        .value(org.hamcrest.Matchers.contains(second.toString())));
        assertInterview(user, firstStages, firstId, "PASSED", 1);
        assertInterview(user, secondStages, secondId, "FAILED", 1);
    }

    private String createInterview(RequestPostProcessor user, String stages) throws Exception {
        var created = mvc.perform(post(stages).with(user).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","kind":"INTERVIEW","title":"Interview","result":"UNKNOWN"}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isCreated()).andReturn();
        return com.jayway.jsonpath.JsonPath.read(created.getResponse().getContentAsString(), "$.id");
    }

    private String interviewUpdate(String result) {
        return """
                {"revision":0,"kind":"INTERVIEW","title":"Interview","result":"%s"}
                """.formatted(result);
    }

    private void linkAndSave(RequestPostProcessor user, UUID application, String mail, String stages,
                             String id, String expected) throws Exception {
        var linked = mvc.perform(post("/api/gmail/messages/" + mail + "/link/" + application)
                        .with(user).with(csrf())).andExpect(status().isOk()).andReturn();
        List<String> results = com.jayway.jsonpath.JsonPath.read(linked.getResponse().getContentAsString(),
                "$.messages[?(@.id == '" + mail + "')].result");
        org.junit.jupiter.api.Assertions.assertEquals(List.of(expected), results);
        mvc.perform(put(stages + "/" + id).with(user).with(csrf()).contentType(MediaType.APPLICATION_JSON)
                        .content(interviewUpdate(results.getFirst()))).andExpect(status().isOk());
    }

    private void assertInterview(RequestPostProcessor user, String stages, String id, String result,
                                 int revision) throws Exception {
        mvc.perform(get(stages).with(user)).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].id").value(id))
                .andExpect(jsonPath("$.items[0].result").value(result))
                .andExpect(jsonPath("$.items[0].revision").value(revision));
    }

    private RequestPostProcessor linkedUser() {
        String subject = "progress-http-" + UUID.randomUUID();
        UUID id = identities.link("google", subject);
        testUsers.add(id);
        var token = new OidcIdToken("synthetic-test-token", Instant.now(), Instant.now().plusSeconds(60),
                Map.of("sub", subject, "name", "Test User"));
        var verified = new DefaultOidcUser(List.of(), token);
        var user = new LinkedOidcUser(id, verified);
        return SecurityMockMvcRequestPostProcessors.authentication(
                new OAuth2AuthenticationToken(user, user.getAuthorities(), "google"));
    }

    private UUID preparingApplication(UUID owner) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into job_application(id, owner_id, request_id, company_name, posting_title, deadline_kind, submission_status)
                values (?, ?, ?, 'Example', 'Backend', 'UNKNOWN', 'PREPARING')
                """, id, owner, UUID.randomUUID());
        return id;
    }

    private UUID submittedApplication(UUID owner) {
        return submittedApplication(owner, "Backend");
    }

    private UUID submittedApplication(UUID owner, String title) {
        UUID id = preparingApplication(owner);
        jdbc.update("""
                update job_application
                set submission_status='SUBMITTED', submitted_on=current_date,
                    submitted_company_name=company_name, posting_title=?, submitted_posting_title=?, revision=revision+1
                where id=?
                """, title, title, id);
        return id;
    }
}
