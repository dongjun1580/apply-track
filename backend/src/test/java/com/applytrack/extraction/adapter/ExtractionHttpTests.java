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

import static org.hamcrest.Matchers.nullValue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = "applytrack.extraction.polling-enabled=false")
@Import(FakeDocumentTextParserConfiguration.class)
class ExtractionHttpTests {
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
    void extractionHttpFollowsOwnerReplayPreviewAndReviewContract() throws Exception {
        var user = linkedUser();
        UUID owner = testUsers.getLast();
        UUID version = version(owner, "resume.pdf");
        UUID requestId = UUID.randomUUID();

        mvc.perform(get("/api/document-versions/" + version + "/extractions"))
                .andExpect(status().isUnauthorized());
        mvc.perform(post("/api/document-versions/" + version + "/extractions")
                        .with(user)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + requestId + "\"}"))
                .andExpect(status().isForbidden());

        var created = mvc.perform(post("/api/document-versions/" + version + "/extractions")
                        .with(user).with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + requestId + "\",\"retryOf\":null}"))
                .andExpect(status().isAccepted())
                .andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.kind").value("DOCUMENT_TEXT"))
                .andExpect(jsonPath("$.documentVersionId").value(version.toString()))
                .andExpect(jsonPath("$.status").value("QUEUED"))
                .andExpect(jsonPath("$.failureCode").value(nullValue()))
                .andExpect(jsonPath("$.charCount").value(nullValue()))
                .andExpect(jsonPath("$.pageCount").value(nullValue()))
                .andExpect(jsonPath("$.completeness").value(nullValue()))
                .andExpect(jsonPath("$.warnings").isEmpty())
                .andExpect(jsonPath("$.reviewedAt").value(nullValue()))
                .andExpect(jsonPath("$.startedAt").value(nullValue()))
                .andExpect(jsonPath("$.finishedAt").value(nullValue()))
                .andExpect(jsonPath("$.file.originalName").value("resume.pdf"))
                .andExpect(jsonPath("$.file.sha256").doesNotExist())
                .andReturn();
        String extractionId = com.jayway.jsonpath.JsonPath.read(created.getResponse().getContentAsString(), "$.id");

        mvc.perform(post("/api/document-versions/" + version + "/extractions")
                        .with(user).with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + requestId + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(extractionId));

        mvc.perform(get("/api/document-versions/" + version + "/extractions?page=0&size=20").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(extractionId))
                .andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get("/api/document-versions/" + version + "/extractions?page=0&page=1").with(user))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_EXTRACTION"));
        mvc.perform(get("/api/extractions/" + extractionId + "?x=1").with(user))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_EXTRACTION"));
        mvc.perform(get("/api/extractions/" + extractionId + "/preview").with(user))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXTRACTION_NOT_READY"));
        mvc.perform(post("/api/extractions/" + extractionId + "/review")
                        .with(user).with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"revision\":0,\"reviewed\":true}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXTRACTION_NOT_SUCCEEDED"));

        String text = "a".repeat(2000) + "\uD83D\uDE00" + "b".repeat(20);
        jdbc.update("""
                update content_extraction
                   set status='SUCCEEDED', extracted_text=?, char_count=?, page_count=1, completeness='UNVERIFIED',
                       warnings='["LAYOUT_UNVERIFIED","OCR_NOT_PERFORMED"]', finished_at=current_timestamp,
                       started_at=current_timestamp
                 where id=?
                """, text, text.length(), UUID.fromString(extractionId));

        mvc.perform(get("/api/extractions/" + extractionId + "/preview?page=0&size=1").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.completeness").value("UNVERIFIED"))
                .andExpect(jsonPath("$.warnings.length()").value(2))
                .andExpect(jsonPath("$.items[0].position").value(1))
                .andExpect(jsonPath("$.items[0].text").value("a".repeat(2000)))
                .andExpect(jsonPath("$.totalElements").value(2));
        mvc.perform(get("/api/extractions/" + extractionId + "/preview?size=51").with(user))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_EXTRACTION"));
        mvc.perform(get("/api/extractions/" + extractionId + "/preview?size=%D9%A1").with(user))
                .andExpect(status().isBadRequest());

        mvc.perform(post("/api/extractions/" + extractionId + "/review")
                        .with(user).with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"revision\":0,\"reviewed\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.reviewed").value(true))
                .andExpect(jsonPath("$.revision").value(1));
        mvc.perform(post("/api/extractions/" + extractionId + "/review")
                        .with(user).with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"revision\":0,\"reviewed\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(1));
        mvc.perform(post("/api/extractions/" + extractionId + "/review")
                        .with(user).with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"revision\":0,\"reviewed\":false}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_EXTRACTION"));

        var stranger = linkedUser();
        mvc.perform(get("/api/extractions/" + extractionId).with(stranger))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("EXTRACTION_NOT_FOUND"));
        mvc.perform(post("/api/document-versions/" + version + "/extractions")
                        .with(user).with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + UUID.randomUUID()
                                + "\",\"padding\":\"" + "a".repeat(1_048_576) + "\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_EXTRACTION"));
    }

    private RequestPostProcessor linkedUser() {
        String subject = "extraction-http-" + UUID.randomUUID();
        UUID id = identities.link("google", subject);
        testUsers.add(id);
        var token = new OidcIdToken("synthetic-test-token", Instant.now(), Instant.now().plusSeconds(60),
                Map.of("sub", subject, "name", "Test User"));
        var verified = new DefaultOidcUser(List.of(), token);
        var user = new LinkedOidcUser(id, verified);
        return SecurityMockMvcRequestPostProcessors.authentication(
                new OAuth2AuthenticationToken(user, user.getAuthorities(), "google"));
    }

    private UUID version(UUID owner, String name) {
        UUID file = UUID.randomUUID();
        jdbc.update("""
                insert into file_asset(id, owner_id, request_id, original_name, storage_key, status,
                    size_bytes, media_type, sha256, ready_at)
                values (?, ?, ?, ?, ?, 'READY', 128, ?, ?, current_timestamp)
                """, file, owner, UUID.randomUUID(), name, "store-" + file, AcceptedDocumentMedia.PDF, SHA256);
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
