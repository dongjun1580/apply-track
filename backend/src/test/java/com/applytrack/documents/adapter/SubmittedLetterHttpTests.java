package com.applytrack.documents.adapter;

import com.applytrack.auth.adapter.web.LinkedOidcUser;
import com.applytrack.auth.application.port.in.LinkExternalIdentity;
import com.applytrack.documents.domain.AcceptedDocumentMedia;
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
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class SubmittedLetterHttpTests {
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
            jdbc.update("delete from submitted_document where owner_id=?", owner);
            jdbc.update("delete from letter_version where owner_id=?", owner);
            jdbc.update("delete from document_version where owner_id=?", owner);
            jdbc.update("delete from document where owner_id=?", owner);
            jdbc.update("delete from file_asset where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from external_identity where user_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void confirmedLetterSubmitRequiresAuthCsrfAndReturnsNullableFileFields() throws Exception {
        var user = linkedUser();
        UUID owner = testUsers.getLast();
        UUID application = submittedApplication(owner);
        UUID letter = letter(owner, application, "CONFIRMED");
        UUID request = UUID.randomUUID();
        String path = "/api/applications/" + application + "/submitted-documents";
        String body = """
                {"requestId":"%s","kind":"COVER_LETTER","letterVersionId":"%s"}
                """.formatted(request, letter);

        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        mvc.perform(post(path).with(user).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());

        var created = mvc.perform(post(path).with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.kind").value("COVER_LETTER"))
                .andExpect(jsonPath("$.letterVersionId").value(letter.toString()))
                .andExpect(jsonPath("$.documentId").value((Object) null))
                .andExpect(jsonPath("$.documentVersionId").value((Object) null))
                .andExpect(jsonPath("$.versionNo").value((Object) null))
                .andExpect(jsonPath("$.documentTitle").value((Object) null))
                .andExpect(jsonPath("$.file").value((Object) null))
                .andReturn();
        String submittedId = com.jayway.jsonpath.JsonPath.read(created.getResponse().getContentAsString(), "$.id");

        mvc.perform(post(path).with(user).with(csrf()).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(submittedId));
        mvc.perform(get(path).with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(submittedId))
                .andExpect(jsonPath("$.items[0].letterVersionId").value(letter.toString()))
                .andExpect(jsonPath("$.items[0].file").value((Object) null));
    }

    @Test
    void draftLetterExistingFileConflictAndInvalidSourcesReturnSafeCodes() throws Exception {
        var user = linkedUser();
        var stranger = linkedUser();
        UUID owner = testUsers.get(testUsers.size() - 2);
        UUID application = submittedApplication(owner);
        UUID draft = letter(owner, application, "DRAFT");
        UUID confirmed = letter(owner, application, "CONFIRMED");
        UUID file = readyFile(owner, "cover.pdf");
        String path = "/api/applications/" + application + "/submitted-documents";

        mvc.perform(post(path).with(user).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""
                        {"requestId":"%s","kind":"COVER_LETTER","letterVersionId":"%s"}
                        """.formatted(UUID.randomUUID(), draft)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LETTER_NOT_CONFIRMED"));

        mvc.perform(post(path).with(user).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""
                        {"requestId":"%s","kind":"COVER_LETTER","fileId":"%s","letterVersionId":"%s"}
                        """.formatted(UUID.randomUUID(), file, confirmed)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_DOCUMENT"));

        mvc.perform(post(path).with(user).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""
                        {"requestId":"%s","kind":"RESUME","letterVersionId":"%s"}
                        """.formatted(UUID.randomUUID(), confirmed)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_DOCUMENT"));

        mvc.perform(post(path).with(user).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""
                        {"requestId":"%s","kind":"COVER_LETTER","fileId":"%s"}
                        """.formatted(UUID.randomUUID(), file)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.file.id").value(file.toString()))
                .andExpect(jsonPath("$.letterVersionId").value((Object) null));

        mvc.perform(post(path).with(user).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""
                        {"requestId":"%s","kind":"COVER_LETTER","letterVersionId":"%s"}
                        """.formatted(UUID.randomUUID(), confirmed)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SUBMITTED_DOCUMENT_EXISTS"));

        mvc.perform(get(path).with(stranger)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
        mvc.perform(post(path).with(stranger).with(csrf()).contentType(MediaType.APPLICATION_JSON).content("""
                        {"requestId":"%s","kind":"COVER_LETTER","letterVersionId":"%s"}
                        """.formatted(UUID.randomUUID(), confirmed)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
    }

    private RequestPostProcessor linkedUser() {
        String subject = "submitted-letter-http-" + UUID.randomUUID();
        UUID id = identities.link("google", subject);
        testUsers.add(id);
        var token = new OidcIdToken("synthetic-test-token", Instant.now(), Instant.now().plusSeconds(60),
                Map.of("sub", subject, "name", "Test User"));
        var verified = new DefaultOidcUser(List.of(), token);
        var user = new LinkedOidcUser(id, verified);
        return SecurityMockMvcRequestPostProcessors.authentication(
                new OAuth2AuthenticationToken(user, user.getAuthorities(), "google"));
    }

    private UUID submittedApplication(UUID owner) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into job_application(
                    id, owner_id, request_id, company_name, posting_title, deadline_kind,
                    submission_status, submitted_on, submitted_company_name, submitted_posting_title)
                values (?, ?, ?, 'Example', 'Backend', 'UNKNOWN', 'SUBMITTED', current_date, 'Example', 'Backend')
                """, id, owner, UUID.randomUUID());
        return id;
    }

    private UUID letter(UUID owner, UUID application, String status) {
        UUID id = UUID.randomUUID();
        if ("CONFIRMED".equals(status)) {
            jdbc.update("""
                    insert into letter_version(
                        id, application_id, owner_id, request_id, preparation_revision, origin, status, revision,
                        company_name, posting_title, confirmed_at)
                    values (?, ?, ?, ?, 0, 'MANUAL', 'CONFIRMED', 1, 'Example', 'Backend', current_timestamp)
                    """, id, application, owner, UUID.randomUUID());
        } else {
            jdbc.update("""
                    insert into letter_version(
                        id, application_id, owner_id, request_id, preparation_revision, origin, status, revision,
                        company_name, posting_title)
                    values (?, ?, ?, ?, 0, 'MANUAL', 'DRAFT', 0, 'Example', 'Backend')
                    """, id, application, owner, UUID.randomUUID());
        }
        return id;
    }

    private UUID readyFile(UUID owner, String name) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into file_asset(id, owner_id, request_id, original_name, storage_key, status,
                    size_bytes, media_type, sha256, ready_at)
                values (?, ?, ?, ?, ?, 'READY', 128, ?, ?, current_timestamp)
                """, id, owner, UUID.randomUUID(), name, "store-" + id, AcceptedDocumentMedia.PDF, SHA256);
        return id;
    }
}
