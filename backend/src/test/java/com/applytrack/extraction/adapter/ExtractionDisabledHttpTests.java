package com.applytrack.extraction.adapter;

import com.applytrack.auth.adapter.web.LinkedOidcUser;
import com.applytrack.auth.application.port.in.LinkExternalIdentity;
import com.applytrack.documents.domain.AcceptedDocumentMedia;
import com.applytrack.extraction.adapter.web.ExtractionRequestSizeFilter;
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
import org.springframework.context.annotation.Import;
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
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "applytrack.extraction.polling-enabled=false",
        "applytrack.extraction.enabled=false"
})
@Import(FakeDocumentTextParserConfiguration.class)
class ExtractionDisabledHttpTests {
    private static final String SHA256 = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

    @Autowired WebApplicationContext context;
    @Autowired LinkExternalIdentity identities;
    @Autowired ExtractionRequestSizeFilter sizeFilter;
    @Autowired JdbcTemplate jdbc;
    private MockMvc mvc;
    private final List<UUID> testUsers = new ArrayList<>();

    @BeforeEach
    void prepare() {
        mvc = MockMvcBuilders.webAppContextSetup(context)
                .addFilters(sizeFilter)
                .apply(springSecurity())
                .build();
    }

    @AfterEach
    void cleanup() {
        for (UUID owner : testUsers) {
            jdbc.update("delete from content_extraction where owner_id=?", owner);
            jdbc.update("delete from document_version where owner_id=?", owner);
            jdbc.update("delete from document where owner_id=?", owner);
            jdbc.update("delete from file_asset where owner_id=?", owner);
            jdbc.update("delete from external_identity where user_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void disabledEngineStillReplaysExistingRequestAndRejectsNewRows() throws Exception {
        var user = linkedUser();
        UUID owner = testUsers.getLast();
        UUID version = version(owner);
        UUID requestId = UUID.randomUUID();
        UUID extractionId = UUID.randomUUID();
        jdbc.update("""
                insert into content_extraction(
                    id, owner_id, kind, document_id, document_version_id, file_asset_id, version_no,
                    original_name, media_type, file_size, file_created_at, request_id, creation_fingerprint,
                    status, engine, pipeline_version)
                select ?, ?, 'DOCUMENT_TEXT', v.document_id, v.id, v.file_asset_id, v.version_no,
                       f.original_name, f.media_type, f.size_bytes, f.created_at, ?, ?,
                       'QUEUED', 'pdfbox-3.0.8', 'doc-text-v1'
                  from document_version v
                  join file_asset f on f.id = v.file_asset_id
                 where v.id = ?
                """,
                extractionId,
                owner,
                requestId,
                com.applytrack.extraction.domain.ExtractionFingerprints.creation(version, null),
                version
        );

        mvc.perform(post("/api/document-versions/" + version + "/extractions")
                        .with(user).with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + requestId + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(extractionId.toString()));
        mvc.perform(post("/api/document-versions/" + version + "/extractions")
                        .with(user).with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + UUID.randomUUID() + "\"}"))
                .andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.code").value("EXTRACTION_UNAVAILABLE"));
        org.assertj.core.api.Assertions.assertThat(
                jdbc.queryForObject("select count(*) from content_extraction where owner_id=?", Integer.class, owner))
                .isEqualTo(1);
    }

    private RequestPostProcessor linkedUser() {
        String subject = "extraction-disabled-" + UUID.randomUUID();
        UUID id = identities.link("google", subject);
        testUsers.add(id);
        var token = new OidcIdToken("synthetic-test-token", Instant.now(), Instant.now().plusSeconds(60),
                Map.of("sub", subject, "name", "Test User"));
        var verified = new DefaultOidcUser(List.of(), token);
        var user = new LinkedOidcUser(id, verified);
        return SecurityMockMvcRequestPostProcessors.authentication(
                new OAuth2AuthenticationToken(user, user.getAuthorities(), "google"));
    }

    private UUID version(UUID owner) {
        UUID file = UUID.randomUUID();
        jdbc.update("""
                insert into file_asset(id, owner_id, request_id, original_name, storage_key, status,
                    size_bytes, media_type, sha256, ready_at)
                values (?, ?, ?, 'resume.pdf', ?, 'READY', 128, ?, ?, current_timestamp)
                """, file, owner, UUID.randomUUID(), "store-" + file, AcceptedDocumentMedia.PDF, SHA256);
        UUID document = UUID.randomUUID();
        jdbc.update("""
                insert into document(id, owner_id, request_id, kind, title, creation_fingerprint)
                values (?, ?, ?, 'RESUME', '이력서', ?)
                """, document, owner, UUID.randomUUID(), SHA256);
        UUID version = UUID.randomUUID();
        jdbc.update("""
                insert into document_version(id, document_id, owner_id, file_asset_id, version_no, request_id)
                values (?, ?, ?, ?, 1, ?)
                """, version, document, owner, file, UUID.randomUUID());
        return version;
    }
}
