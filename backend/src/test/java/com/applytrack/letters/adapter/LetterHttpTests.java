package com.applytrack.letters.adapter;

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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class LetterHttpTests {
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
            jdbc.update("delete from letter_answer where owner_id=?", owner);
            jdbc.update("delete from letter_input where owner_id=?", owner);
            jdbc.update("update letter_version set parent_letter_id=null where owner_id=?", owner);
            jdbc.update("delete from letter_version where owner_id=?", owner);
            jdbc.update("delete from preparation_source where owner_id=?", owner);
            jdbc.update("delete from question where owner_id=?", owner);
            jdbc.update("delete from question_capture where owner_id=?", owner);
            jdbc.update("delete from document_version where owner_id=?", owner);
            jdbc.update("delete from document where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from file_asset where owner_id=?", owner);
            jdbc.update("delete from external_identity where user_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void createListDetailAndSaveFollowLetterContract() throws Exception {
        var user = linkedUser();
        UUID owner = testUsers.getLast();
        UUID application = preparingApplication(owner);
        UUID questionId = question(owner, application);

        mvc.perform(get("/api/applications/" + application + "/letters"))
                .andExpect(status().isUnauthorized());

        mvc.perform(post("/api/applications/" + application + "/letters")
                        .with(user)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","preparationRevision":0}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isForbidden());

        var created = mvc.perform(post("/api/applications/" + application + "/letters")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","preparationRevision":0}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.origin").value("MANUAL"))
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.confirmedAt").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.parentLetterId").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.revision").value(0))
                .andExpect(jsonPath("$.answers[0].text").value(""))
                .andExpect(jsonPath("$.posting.companyName").value("Example"))
                .andReturn();
        String letterId = com.jayway.jsonpath.JsonPath.read(created.getResponse().getContentAsString(), "$.id");

        mvc.perform(get("/api/applications/" + application + "/letters").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(20))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].id").value(letterId))
                .andExpect(jsonPath("$.items[0].questionCount").value(1))
                .andExpect(jsonPath("$.items[0].status").value("DRAFT"))
                .andExpect(jsonPath("$.items[0].confirmedAt").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.items[0].parentLetterId").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.items[0].posting").doesNotExist())
                .andExpect(jsonPath("$.items[0].answers").doesNotExist());

        mvc.perform(put("/api/applications/" + application + "/letters/" + letterId + "/answers")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":0,"answers":[{"questionId":"%s","text":"직접 작성"}]}
                                """.formatted(questionId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(1))
                .andExpect(jsonPath("$.answers[0].text").value("직접 작성"));

        mvc.perform(get("/api/applications/" + application + "/letters/" + letterId).with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.answers[0].prompt").value("문항"))
                .andExpect(jsonPath("$.answers[0].text").value("직접 작성"));
    }

    @Test
    void invalidBodiesMissingLettersAndUnconfirmedQuestionsReturnSafeCodes() throws Exception {
        var user = linkedUser();
        UUID owner = testUsers.getLast();
        UUID application = preparingApplication(owner);

        mvc.perform(post("/api/applications/" + application + "/letters")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","preparationRevision":null}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_LETTER"));

        mvc.perform(post("/api/applications/" + application + "/letters")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","preparationRevision":0}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("QUESTIONS_NOT_CONFIRMED"));

        mvc.perform(get("/api/applications/" + application + "/letters/" + UUID.randomUUID()).with(user))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("LETTER_NOT_FOUND"));

        mvc.perform(get("/api/applications/" + UUID.randomUUID() + "/letters").with(user))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));

        mvc.perform(get("/api/applications/" + application + "/letters?page=-1").with(user))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_LETTER"));
    }

    @Test
    void confirmationForkReplayAndSafeErrorCodesFollowContract() throws Exception {
        var user = linkedUser();
        UUID owner = testUsers.getLast();
        UUID application = preparingApplication(owner);
        UUID questionId = question(owner, application);

        var created = mvc.perform(post("/api/applications/" + application + "/letters")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","preparationRevision":0}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isCreated())
                .andReturn();
        String letterId = com.jayway.jsonpath.JsonPath.read(created.getResponse().getContentAsString(), "$.id");

        mvc.perform(post("/api/applications/" + application + "/letters/" + letterId + "/confirmation")
                        .with(user)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":0,"answers":[{"questionId":"%s","text":"확정"}],"reviewed":true,"siteLimitsReviewed":true}
                                """.formatted(questionId)))
                .andExpect(status().isForbidden());

        mvc.perform(post("/api/applications/" + application + "/letters/" + letterId + "/confirmation")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":0,"answers":[{"questionId":"%s","text":"   "}],"reviewed":true,"siteLimitsReviewed":true}
                                """.formatted(questionId)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_LETTER"));

        mvc.perform(post("/api/applications/" + application + "/letters/" + letterId + "/confirmation")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":0,"answers":[{"questionId":"%s","text":"확정 답"}],"reviewed":true,"siteLimitsReviewed":false}
                                """.formatted(questionId)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_LETTER"));

        mvc.perform(post("/api/applications/" + application + "/letters/" + letterId + "/fork")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s"}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LETTER_NOT_CONFIRMED"));

        mvc.perform(post("/api/applications/" + application + "/letters/" + letterId + "/confirmation")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":0,"answers":[{"questionId":"%s","text":"확정 답"}],"reviewed":true,"siteLimitsReviewed":true}
                                """.formatted(questionId)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.revision").value(1))
                .andExpect(jsonPath("$.confirmedAt").isNotEmpty())
                .andExpect(jsonPath("$.answers[0].text").value("확정 답"));

        mvc.perform(put("/api/applications/" + application + "/letters/" + letterId + "/answers")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":1,"answers":[{"questionId":"%s","text":"수정"}]}
                                """.formatted(questionId)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LETTER_CONFIRMED"));

        UUID forkKey = UUID.randomUUID();
        var forked = mvc.perform(post("/api/applications/" + application + "/letters/" + letterId + "/fork")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s"}
                                """.formatted(forkKey)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.revision").value(0))
                .andExpect(jsonPath("$.parentLetterId").value(letterId))
                .andExpect(jsonPath("$.confirmedAt").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(jsonPath("$.answers[0].text").value("확정 답"))
                .andReturn();
        String forkId = com.jayway.jsonpath.JsonPath.read(forked.getResponse().getContentAsString(), "$.id");

        mvc.perform(post("/api/applications/" + application + "/letters/" + letterId + "/fork")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s"}
                                """.formatted(forkKey)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(forkId));

        mvc.perform(post("/api/applications/" + application + "/letters")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","preparationRevision":0}
                                """.formatted(forkKey)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REQUEST_CONFLICT"));

        UUID limitedApp = preparingApplication(owner);
        UUID limitedQuestion = question(owner, limitedApp);
        jdbc.update("""
                update question set limit_value=2, limit_unit='CHARACTERS', space_policy='INCLUDED'
                where id=?
                """, limitedQuestion);
        var limited = mvc.perform(post("/api/applications/" + limitedApp + "/letters")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"requestId":"%s","preparationRevision":0}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isCreated())
                .andReturn();
        String limitedId = com.jayway.jsonpath.JsonPath.read(limited.getResponse().getContentAsString(), "$.id");
        mvc.perform(post("/api/applications/" + limitedApp + "/letters/" + limitedId + "/confirmation")
                        .with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":0,"answers":[{"questionId":"%s","text":"가가가"}],"reviewed":true,"siteLimitsReviewed":true}
                                """.formatted(limitedQuestion)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("ANSWER_LIMIT_EXCEEDED"));
        mvc.perform(get("/api/applications/" + limitedApp + "/letters/" + limitedId).with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.answers[0].text").value(""));
    }

    private RequestPostProcessor linkedUser() {
        String subject = "letter-http-" + UUID.randomUUID();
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

    private UUID question(UUID owner, UUID application) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into question(
                    id, application_id, owner_id, position, prompt, limit_value, limit_unit, space_policy, confirmed)
                values (?, ?, ?, 1, '문항', null, 'UNKNOWN', 'UNKNOWN', true)
                """, id, application, owner);
        return id;
    }
}
