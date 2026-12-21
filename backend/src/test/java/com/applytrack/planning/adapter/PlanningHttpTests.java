package com.applytrack.planning.adapter;

import com.applytrack.auth.adapter.web.LinkedOidcUser;
import com.applytrack.auth.application.port.in.LinkExternalIdentity;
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
class PlanningHttpTests {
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
            jdbc.update("delete from application_schedule where owner_id=?", owner);
            jdbc.update("delete from review_task where owner_id=?", owner);
            jdbc.update("delete from application_stage where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from external_identity where user_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void schedulesAndTasksFollowOwnerContractWithCsrfHeaderOnDelete() throws Exception {
        var user = linkedUser();
        UUID owner = testUsers.getLast();
        UUID preparing = preparingApplication(owner);
        UUID submitted = submittedApplication(owner);

        mvc.perform(get("/api/applications/" + submitted + "/schedules"))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/schedules/upcoming"))
                .andExpect(status().isUnauthorized());

        var createdTask = mvc.perform(post("/api/applications/" + preparing + "/tasks")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","title":"  준비 확인  ","linkUrl":null,"notes":null,"status":"OPEN"}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("준비 확인"))
                .andExpect(jsonPath("$.linkUrl").value(""))
                .andExpect(jsonPath("$.notes").value(""))
                .andExpect(jsonPath("$.completedAt").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.hiddenAt").value(org.hamcrest.Matchers.nullValue()))
                .andReturn();
        String taskId = com.jayway.jsonpath.JsonPath.read(createdTask.getResponse().getContentAsString(), "$.id");
        mvc.perform(delete("/api/applications/" + preparing + "/tasks/" + taskId + "?revision=0")
                        .with(user).with(csrf().asHeader()))
                .andExpect(status().isNoContent());
        mvc.perform(delete("/api/applications/" + preparing + "/tasks/" + taskId + "?revision=9")
                        .with(user).with(csrf().asHeader()))
                .andExpect(status().isNoContent());

        mvc.perform(post("/api/applications/" + preparing + "/schedules")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(scheduleBody(UUID.randomUUID(), null, "면접", "PLANNED")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_SUBMITTED"));

        mvc.perform(post("/api/applications/" + submitted + "/schedules")
                        .with(user)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(scheduleBody(UUID.randomUUID(), null, "면접", "PLANNED")))
                .andExpect(status().isForbidden());

        UUID request = UUID.randomUUID();
        var created = mvc.perform(post("/api/applications/" + submitted + "/schedules")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(scheduleBody(request, null, "  1차 면접  ", "PLANNED")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.title").value("1차 면접"))
                .andExpect(jsonPath("$.stageId").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.stageTitle").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.stageHidden").value(false))
                .andExpect(jsonPath("$.timeZone").value("Asia/Seoul"))
                .andExpect(jsonPath("$.joinUrl").value(""))
                .andExpect(jsonPath("$.revision").value(0))
                .andReturn();
        String scheduleId = com.jayway.jsonpath.JsonPath.read(created.getResponse().getContentAsString(), "$.id");

        mvc.perform(get("/api/applications/" + submitted + "/schedules").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(20))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].id").value(scheduleId));

        mvc.perform(put("/api/applications/" + submitted + "/schedules/" + scheduleId)
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":0,"stageId":null,"title":"1차 면접","startsAt":"2026-12-22T18:00:00+09:00",
                                 "timeZone":"Asia/Seoul","location":"","joinUrl":"","materials":"","notes":"","status":"COMPLETED"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.completedAt").isNotEmpty())
                .andExpect(jsonPath("$.revision").value(1));

        mvc.perform(delete("/api/applications/" + submitted + "/schedules/" + scheduleId + "?revision=1")
                        .with(user).with(csrf().asHeader()))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/applications/" + submitted + "/schedules").with(user))
                .andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(delete("/api/applications/" + submitted + "/schedules/" + scheduleId + "?revision=0")
                        .with(user).with(csrf().asHeader()))
                .andExpect(status().isNoContent());
        mvc.perform(put("/api/applications/" + submitted + "/schedules/" + scheduleId)
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":0,"stageId":null,"title":"1차 면접","startsAt":"2026-12-22T18:00:00+09:00",
                                 "timeZone":"Asia/Seoul","location":"","joinUrl":"","materials":"","notes":"","status":"PLANNED"}
                                """))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("SCHEDULE_NOT_FOUND"));

        mvc.perform(post("/api/applications/" + submitted + "/schedules")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(scheduleBody(request, null, "1차 면접", "PLANNED")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(scheduleId))
                .andExpect(jsonPath("$.hiddenAt").isNotEmpty());
    }

    @Test
    void invalidInputsOwnershipReplayUpcomingAndTrashFollowContract() throws Exception {
        var user = linkedUser();
        var other = linkedUser();
        UUID owner = testUsers.getFirst();
        UUID submitted = submittedApplication(owner);
        UUID request = UUID.randomUUID();

        mvc.perform(post("/api/applications/" + submitted + "/schedules")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","stageId":null,"title":"면접","startsAt":"2026-12-22T18:00:00",
                                 "timeZone":"Asia/Seoul","location":"","joinUrl":"","materials":"","notes":"","status":"PLANNED"}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SCHEDULE"));
        mvc.perform(post("/api/applications/" + submitted + "/tasks")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","title":"할 일","linkUrl":"https://user:pass@example.test","notes":"","status":"OPEN"}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_TASK"));
        mvc.perform(get("/api/applications/" + submitted + "/schedules?page=-1").with(user))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SCHEDULE"));
        mvc.perform(get("/api/applications/" + submitted + "/tasks?sort=NEWEST").with(user))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_TASK"));
        mvc.perform(get("/api/schedules/upcoming?size=21").with(user))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SCHEDULE"));
        mvc.perform(get("/api/schedules/upcoming?page=0").with(user))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SCHEDULE"));

        var created = mvc.perform(post("/api/applications/" + submitted + "/schedules")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(scheduleBody(request, null, "면접", "PLANNED")))
                .andExpect(status().isCreated())
                .andReturn();
        String scheduleId = com.jayway.jsonpath.JsonPath.read(created.getResponse().getContentAsString(), "$.id");
        mvc.perform(post("/api/applications/" + submitted + "/schedules")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(scheduleBody(request, null, "면접", "PLANNED")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(scheduleId));
        mvc.perform(post("/api/applications/" + submitted + "/schedules")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(scheduleBody(request, null, "다른 면접", "PLANNED")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REQUEST_CONFLICT"));

        mvc.perform(get("/api/applications/" + submitted + "/schedules").with(other))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
        mvc.perform(delete("/api/applications/" + submitted + "/schedules/" + scheduleId + "?revision=0").with(user))
                .andExpect(status().isForbidden());
        mvc.perform(delete("/api/applications/" + submitted + "/schedules/" + scheduleId)
                        .with(user).with(csrf().asHeader()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SCHEDULE"));

        mvc.perform(get("/api/schedules/upcoming").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.asOf").isNotEmpty())
                .andExpect(jsonPath("$.items").isArray());

        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", submitted);
        mvc.perform(get("/api/applications/" + submitted + "/schedules").with(user))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
        mvc.perform(post("/api/applications/" + submitted + "/schedules")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(scheduleBody(request, null, "면접", "PLANNED")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
        mvc.perform(get("/api/schedules/upcoming").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(0));

        jdbc.update("update job_application set trashed_at=null where id=?", submitted);
        mvc.perform(get("/api/applications/" + submitted + "/schedules").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(scheduleId));
    }

    private static String scheduleBody(UUID requestId, UUID stageId, String title, String status) {
        String stage = stageId == null ? "null" : "\"" + stageId + "\"";
        return """
                {"requestId":"%s","stageId":%s,"title":"%s","startsAt":"2026-12-22T18:00:00+09:00",
                 "timeZone":"Asia/Seoul","location":null,"joinUrl":null,"materials":null,"notes":null,"status":"%s"}
                """.formatted(requestId, stage, title, status);
    }

    private RequestPostProcessor linkedUser() {
        String subject = "planning-http-" + UUID.randomUUID();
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
        UUID id = preparingApplication(owner);
        jdbc.update("""
                update job_application
                set submission_status='SUBMITTED', submitted_on=current_date,
                    submitted_company_name=company_name, submitted_posting_title=posting_title, revision=revision+1
                where id=?
                """, id);
        return id;
    }
}
