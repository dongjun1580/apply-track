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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class ApplicationManagementHttpTests {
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

    @Test
    void editTrashRestoreAndTrashListFollowTheOwnerContract() throws Exception {
        var user = linkedUser();
        UUID request = UUID.randomUUID();
        String saved = mvc.perform(post("/api/applications").with(user).with(csrf())
                .contentType("application/json").content(createBody(request, "Engineer")))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        String id = JsonMapper.builder().build().readTree(saved).path("id").asText();
        LocalDate today = LocalDate.now(ZoneId.of("Asia/Seoul"));
        mvc.perform(post("/api/applications/" + id + "/submission").with(user).with(csrf())
                .contentType("application/json")
                .content("{\"submittedOn\":\"" + today + "\",\"revision\":0}"))
                .andExpect(status().isOk());

        mvc.perform(put("/api/applications/" + id).with(user).with(csrf()).contentType("application/json")
                .content(editBody(1, "Edited Co", "Edited Title")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.companyName").value("Edited Co"))
                .andExpect(jsonPath("$.postingTitle").value("Edited Title"))
                .andExpect(jsonPath("$.revision").value(2))
                .andExpect(jsonPath("$.submissionStatus").value("SUBMITTED"))
                .andExpect(jsonPath("$.submittedPosting.postingTitle").value("Engineer"));
        mvc.perform(put("/api/applications/" + id).with(user).with(csrf()).contentType("application/json")
                .content(editBody(0, "Edited Co", "Edited Title")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(2));
        mvc.perform(post("/api/applications").with(user).with(csrf()).contentType("application/json")
                .content(createBody(request, "Engineer")))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.postingTitle").value("Edited Title"));

        mvc.perform(delete("/api/applications/" + id + "?revision=2").with(user).with(csrf().asHeader()))
                .andExpect(status().isNoContent());
        mvc.perform(get("/api/applications/" + id).with(user)).andExpect(status().isNotFound());
        mvc.perform(get("/api/applications").with(user)).andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(delete("/api/applications/" + id + "?revision=0").with(user).with(csrf().asHeader()))
                .andExpect(status().isNoContent());
        mvc.perform(post("/api/applications").with(user).with(csrf()).contentType("application/json")
                .content(createBody(request, "Engineer")))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
        mvc.perform(get("/api/applications/trash").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].id").value(id))
                .andExpect(jsonPath("$.items[0].companyName").value("Edited Co"))
                .andExpect(jsonPath("$.items[0].postingTitle").value("Edited Title"))
                .andExpect(jsonPath("$.items[0].submissionStatus").value("SUBMITTED"))
                .andExpect(jsonPath("$.items[0].submittedOn").value(today.toString()))
                .andExpect(jsonPath("$.items[0].revision").value(3))
                .andExpect(jsonPath("$.items[0].trashedAt").isNotEmpty())
                .andExpect(jsonPath("$.items[0].jobDescription").doesNotExist())
                .andExpect(jsonPath("$.items[0].memo").doesNotExist())
                .andExpect(jsonPath("$.items[0].deadline").doesNotExist())
                .andExpect(jsonPath("$.items[0].sourceUrl").doesNotExist());

        mvc.perform(post("/api/applications/" + id + "/restore").with(user).with(csrf())
                .contentType("application/json").content("{\"revision\":3}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(id))
                .andExpect(jsonPath("$.revision").value(4))
                .andExpect(jsonPath("$.submissionStatus").value("SUBMITTED"))
                .andExpect(jsonPath("$.submittedPosting.postingTitle").value("Engineer"));
        mvc.perform(post("/api/applications/" + id + "/restore").with(user).with(csrf())
                .contentType("application/json").content("{\"revision\":0}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(4));
        mvc.perform(get("/api/applications/" + id).with(user)).andExpect(status().isOk());
        mvc.perform(get("/api/applications/trash").with(user)).andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test
    void writesRequireAuthenticationCsrfAndOwnership() throws Exception {
        var user = linkedUser();
        var other = linkedUser();
        String id = register(user);
        mvc.perform(put("/api/applications/" + id).with(csrf()).contentType("application/json")
                .content(editBody(0, "Example", "Engineer"))).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/applications/" + id).with(user).contentType("application/json")
                .content(editBody(0, "Example", "Engineer"))).andExpect(status().isForbidden());
        mvc.perform(delete("/api/applications/" + id + "?revision=0").with(user))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/applications/" + id + "/restore").with(user).contentType("application/json")
                .content("{\"revision\":0}")).andExpect(status().isForbidden());
        mvc.perform(get("/api/applications/trash")).andExpect(status().isUnauthorized());
        mvc.perform(put("/api/applications/" + id).with(other).with(csrf()).contentType("application/json")
                .content(editBody(0, "Example", "Hijack"))).andExpect(status().isNotFound());
        mvc.perform(delete("/api/applications/" + id + "?revision=0").with(other).with(csrf().asHeader()))
                .andExpect(status().isNotFound());
        mvc.perform(get("/api/applications/" + id).with(user)).andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(0));
    }

    @Test
    void malformedEditTrashRestoreAndTrashQueriesAreRejected() throws Exception {
        var user = linkedUser();
        String id = register(user);
        mvc.perform(put("/api/applications/" + id).with(user).with(csrf()).contentType("application/json")
                .content("{\"revision\":0,\"companyName\":\"Example\",\"postingTitle\":\"Engineer\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_APPLICATION"));
        mvc.perform(put("/api/applications/" + id).with(user).with(csrf()).contentType("application/json")
                .content("{")).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_APPLICATION"));
        mvc.perform(put("/api/applications/" + id).with(user).with(csrf()).contentType("application/json")
                .content(editBody(0, " ", "Engineer"))).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_APPLICATION"));
        mvc.perform(delete("/api/applications/" + id).with(user).with(csrf().asHeader()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_APPLICATION"));
        mvc.perform(delete("/api/applications/" + id + "?revision=-1").with(user).with(csrf().asHeader()))
                .andExpect(status().isBadRequest());
        mvc.perform(delete("/api/applications/" + id + "?revision=0&revision=1").with(user).with(csrf().asHeader()))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/api/applications/" + id + "/restore").with(user).with(csrf())
                .contentType("application/json").content("{}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_APPLICATION"));
        mvc.perform(get("/api/applications/trash?sort=NEWEST").with(user)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_APPLICATION"));
        mvc.perform(get("/api/applications/trash?page=-1").with(user)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/applications/trash?size=0").with(user)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/applications/" + id).with(user)).andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(0));
        mvc.perform(put("/api/applications/" + id).with(user).with(csrf()).contentType("application/json")
                .content(editBody(5, "Example", "Changed")))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REVISION_CONFLICT"));
    }

    @Test
    void trashPathIsNotTreatedAsAnApplicationIdAndActiveListQueryStaysCompatible() throws Exception {
        var user = linkedUser();
        register(user);
        mvc.perform(get("/api/applications/trash").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(20))
                .andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get("/api/applications?sort=NEWEST").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
        String body = mvc.perform(get("/api/applications/trash?page=0&size=1").with(user))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(JsonMapper.builder().build().readTree(body).path("items").isArray()).isTrue();
    }

    @Test
    void searchesActiveApplicationsByNameOrTitleOnly() throws Exception {
        var user = linkedUser();
        register(user);
        for (String term : List.of(" xAMp ", "GINE")) {
            mvc.perform(get("/api/applications").param("q", term).with(user))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.totalElements").value(1));
        }
        mvc.perform(get("/api/applications").param("q", "description").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get("/api/applications").param("q", "Example", "Engineer").with(user))
                .andExpect(status().isBadRequest());
    }

    private RequestPostProcessor linkedUser() {
        String subject = "manage-http-" + UUID.randomUUID();
        UUID id = identities.link("google", subject);
        testUsers.add(id);
        var token = new OidcIdToken("synthetic-test-token", Instant.now(), Instant.now().plusSeconds(60),
                Map.of("sub", subject, "name", "Test User"));
        var verified = new DefaultOidcUser(List.of(), token);
        var user = new LinkedOidcUser(id, verified);
        return SecurityMockMvcRequestPostProcessors.authentication(
                new OAuth2AuthenticationToken(user, user.getAuthorities(), "google"));
    }

    private String register(RequestPostProcessor user) throws Exception {
        String saved = mvc.perform(post("/api/applications").with(user).with(csrf())
                .contentType("application/json").content(createBody(UUID.randomUUID(), "Engineer")))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString();
        return JsonMapper.builder().build().readTree(saved).path("id").asText();
    }

    private String createBody(UUID request, String title) {
        return """
                {"requestId":"%s","companyName":"Example","postingTitle":"%s",
                 "jobDescription":"Test job description",
                 "deadline":{"kind":"DATE","date":"2027-01-15"}}
                """.formatted(request, title);
    }

    private String editBody(long revision, String company, String title) {
        return """
                {"revision":%d,"companyName":"%s","postingTitle":"%s","sourceUrl":null,
                 "jobDescription":"Test job description","qualifications":null,"memo":null,
                 "deadline":{"kind":"DATE","date":"2027-01-15"}}
                """.formatted(revision, company, title);
    }
}
