package com.applytrack.preparationsources.adapter;

import com.applytrack.auth.adapter.web.LinkedOidcUser;
import com.applytrack.auth.application.port.in.LinkExternalIdentity;
import com.applytrack.preparationsources.domain.AcceptedSourceMedia;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class SourceSelectionHttpTests {
    private static final String SHA256 = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    private static final String FINGERPRINT = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";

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
            jdbc.update("delete from preparation_source where owner_id=?", owner);
            jdbc.update("delete from document_version where owner_id=?", owner);
            jdbc.update("delete from document where owner_id=?", owner);
            jdbc.update("delete from file_asset where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from external_identity where user_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void ownerCanReadAndReplaceSourcesWhileInvalidRequestsStaySafe() throws Exception {
        var user = linkedUser();
        UUID owner = testUsers.getLast();
        UUID application = preparingApplication(owner);
        UUID resumeVersion = libraryVersion(owner, "RESUME", "이력서", "resume.pdf", AcceptedSourceMedia.PDF);
        UUID coverVersion = libraryVersion(owner, "COVER_LETTER", "자소서", "cover.docx", AcceptedSourceMedia.DOCX);
        String path = "/api/applications/" + application + "/preparation/sources";

        mvc.perform(get(path)).andExpect(status().isUnauthorized());

        mvc.perform(get(path).with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.applicationId").value(application.toString()))
                .andExpect(jsonPath("$.submissionStatus").value("PREPARING"))
                .andExpect(jsonPath("$.revision").value(0))
                .andExpect(jsonPath("$.sources").isEmpty());

        mvc.perform(put(path).with(user)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":0,"sources":[{"kind":"RESUME","documentVersionId":"%s"}]}
                                """.formatted(resumeVersion)))
                .andExpect(status().isForbidden());

        mvc.perform(put(path).with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":0,"sources":[
                                  {"kind":"RESUME","documentVersionId":"%s"},
                                  {"kind":"COVER_LETTER","documentVersionId":"%s"}
                                ]}
                                """.formatted(resumeVersion, coverVersion)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(1))
                .andExpect(jsonPath("$.sources[0].kind").value("COVER_LETTER"))
                .andExpect(jsonPath("$.sources[1].kind").value("RESUME"))
                .andExpect(jsonPath("$.sources[1].documentVersionId").value(resumeVersion.toString()))
                .andExpect(jsonPath("$.sources[1].inLibrary").value(true))
                .andExpect(jsonPath("$.sources[1].file.originalName").value("resume.pdf"));

        mvc.perform(put(path).with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":1,"sources":[{"kind":"resume","documentVersionId":"%s"}]}
                                """.formatted(resumeVersion)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SOURCE_SELECTION"));

        mvc.perform(put(path).with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"sources":[]}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_SOURCE_SELECTION"));

        mvc.perform(put(path).with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":0,"sources":[{"kind":"RESUME","documentVersionId":"%s"}]}
                                """.formatted(resumeVersion)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REVISION_CONFLICT"));

        mvc.perform(get("/api/applications/" + UUID.randomUUID() + "/preparation/sources").with(user))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));

        mvc.perform(put(path).with(user).with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"revision":1,"sources":[{"kind":"RESUME","documentVersionId":"%s"}]}
                                """.formatted(UUID.randomUUID())))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("DOCUMENT_VERSION_NOT_FOUND"));
    }

    private RequestPostProcessor linkedUser() {
        String subject = "source-http-" + UUID.randomUUID();
        UUID id = identities.link("google", subject);
        testUsers.add(id);
        var token = new OidcIdToken("synthetic-test-token", Instant.now(), Instant.now().plusSeconds(60),
                Map.of("sub", subject, "name", "Test User"));
        var verified = new DefaultOidcUser(List.of(), token);
        var user = new LinkedOidcUser(id, verified);
        return SecurityMockMvcRequestPostProcessors.authentication(
                new OAuth2AuthenticationToken(user, user.getAuthorities(), "google"));
    }

    private UUID libraryVersion(UUID owner, String kind, String title, String fileName, String mediaType) {
        UUID fileId = UUID.randomUUID();
        jdbc.update("""
                insert into file_asset(id, owner_id, request_id, original_name, storage_key, status,
                    size_bytes, media_type, sha256, ready_at)
                values (?, ?, ?, ?, ?, 'READY', 128, ?, ?, current_timestamp)
                """, fileId, owner, UUID.randomUUID(), fileName, "store-" + fileId, mediaType, SHA256);
        UUID documentId = UUID.randomUUID();
        UUID versionId = UUID.randomUUID();
        jdbc.update("""
                insert into document(id, owner_id, request_id, kind, title, in_library, revision, creation_fingerprint)
                values (?, ?, ?, ?, ?, true, 0, ?)
                """, documentId, owner, UUID.randomUUID(), kind, title, FINGERPRINT);
        jdbc.update("""
                insert into document_version(id, document_id, owner_id, file_asset_id, version_no, request_id)
                values (?, ?, ?, ?, 1, ?)
                """, versionId, documentId, owner, fileId, UUID.randomUUID());
        return versionId;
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
