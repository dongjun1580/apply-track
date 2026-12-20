package com.applytrack.applications.adapter;

import com.applytrack.auth.adapter.web.LinkedOidcUser;
import com.applytrack.auth.application.port.in.LinkExternalIdentity;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@Import(ApplicationListHttpTests.FixedUtcClock.class)
class ApplicationListHttpTests {
    private static final Instant NOW = Instant.parse("2026-12-21T09:00:00Z");
    private static final LocalDate TODAY = LocalDate.of(2026, 12, 21);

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
        for (UUID id : testUsers) {
            jdbc.update("delete from job_application where owner_id=?", id);
            jdbc.update("delete from external_identity where user_id=?", id);
            jdbc.update("delete from app_user where id=?", id);
        }
    }

    @Test
    void omittedQueryKeepsNewestDefaultAndCompatibleStatusFilter() throws Exception {
        var user = linkedUser();
        UUID owner = currentOwner();
        UUID older = insert(owner, "older", "OPEN", null, null, "PREPARING", "2026-12-10T00:00:00Z");
        UUID newer = insert(owner, "newer", "UNKNOWN", null, null, "SUBMITTED", "2026-12-11T00:00:00Z");

        mvc.perform(get("/api/applications").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(20))
                .andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.items[0].id").value(newer.toString()))
                .andExpect(jsonPath("$.items[1].id").value(older.toString()))
                .andExpect(jsonPath("$.items[0].jobDescription").doesNotExist());
        mvc.perform(get("/api/applications?submissionStatus=PREPARING").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].id").value(older.toString()));
        mvc.perform(get("/api/applications?submissionStatus=ALL&sort=NEWEST&deadline=ALL").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void deadlineFilterUsesCapturedSeoulTime() throws Exception {
        var user = linkedUser();
        UUID owner = currentOwner();
        UUID today = insert(owner, "today", "DATE", TODAY, null, "PREPARING", "2026-12-12T00:00:00Z");
        insert(owner, "soon", "DATE", TODAY.plusDays(1), null, "PREPARING", "2026-12-12T00:00:01Z");
        insert(owner, "closed-exact", "DATE_TIME", null, OffsetDateTime.parse("2026-12-21T18:00:00+09:00"),
                "PREPARING", "2026-12-12T00:00:02Z");

        mvc.perform(get("/api/applications?deadline=TODAY&sort=DEADLINE").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].id").value(today.toString()));
        mvc.perform(get("/api/applications?deadline=CLOSED").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/applications?deadline=SOON").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1));
    }

    @Test
    void invalidDuplicateBlankUnknownAndPageBoundsAreRejected() throws Exception {
        var user = linkedUser();
        mvc.perform(get("/api/applications?page=-1").with(user)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/applications?page=1.5").with(user)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/applications?page=%2B1").with(user)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/applications?size=0").with(user)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/applications?size=101").with(user)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/applications?sort=").with(user)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/applications?deadline=%20").with(user)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/applications?submissionStatus=preparing").with(user)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/applications?sort=NEWEST&sort=DEADLINE").with(user)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/applications?foo=1").with(user)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/applications?page=2147483648").with(user)).andExpect(status().isBadRequest());
        mvc.perform(get("/api/applications?page=2147483647&size=1").with(user)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isEmpty())
                .andExpect(jsonPath("$.totalElements").value(0));
    }

    private RequestPostProcessor linkedUser() {
        String subject = "list-http-" + UUID.randomUUID();
        UUID id = identities.link("google", subject);
        testUsers.add(id);
        var token = new OidcIdToken("synthetic-test-token", Instant.now(), Instant.now().plusSeconds(60),
                Map.of("sub", subject, "name", "Test User"));
        var verified = new DefaultOidcUser(List.of(), token);
        var user = new LinkedOidcUser(id, verified);
        return SecurityMockMvcRequestPostProcessors.authentication(
                new OAuth2AuthenticationToken(user, user.getAuthorities(), "google"));
    }

    private UUID currentOwner() {
        return testUsers.getLast();
    }

    private UUID insert(
            UUID owner,
            String title,
            String kind,
            LocalDate date,
            OffsetDateTime closesAt,
            String status,
            String createdAt
    ) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into job_application(
                    id, owner_id, request_id, company_name, posting_title,
                    deadline_kind, deadline_date, deadline_closes_at,
                    submission_status, submitted_on, created_at, updated_at)
                values (?,?,?,?,?,?,?,?,?,?,?,?)
                """,
                id, owner, UUID.randomUUID(), "Example", title, kind, date, closesAt, status,
                "SUBMITTED".equals(status) ? TODAY : null,
                OffsetDateTime.parse(createdAt), OffsetDateTime.parse(createdAt));
        return id;
    }

    @TestConfiguration
    static class FixedUtcClock {
        @Bean
        @Primary
        Clock fixedApplicationListClock() {
            return Clock.fixed(NOW, ZoneOffset.UTC);
        }
    }
}
