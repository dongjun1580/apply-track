package com.applytrack.extraction.adapter;

import com.applytrack.auth.adapter.web.LinkedOidcUser;
import com.applytrack.auth.application.port.in.LinkExternalIdentity;
import com.applytrack.extraction.adapter.web.ExtractionRequestSizeFilter;
import com.applytrack.preparation.domain.CaptureImageMedia;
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
@Import({FakeDocumentTextParserConfiguration.class, FakeCaptureOcrProviderConfiguration.class})
class CaptureExtractionHttpTests {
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
            jdbc.update("delete from question_capture where owner_id=?", owner);
            jdbc.update("delete from question where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from file_asset where owner_id=?", owner);
            jdbc.update("delete from external_identity where user_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void captureHttpFollowsOwnerReplayPreviewAndRejectsDocumentRoutes() throws Exception {
        var user = linkedUser();
        UUID owner = testUsers.getLast();
        UUID application = preparingApplication(owner);
        UUID capture = capture(owner, application, "문항.png");
        UUID requestId = UUID.randomUUID();
        String base = "/api/applications/" + application + "/preparation";

        mvc.perform(get(base).with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.automaticExtractionAvailable").value(true));
        mvc.perform(post(base + "/captures/" + capture + "/extractions")
                        .with(user)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + requestId + "\"}"))
                .andExpect(status().isForbidden());

        var created = mvc.perform(post(base + "/captures/" + capture + "/extractions")
                        .with(user).with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + requestId + "\",\"retryOf\":null}"))
                .andExpect(status().isAccepted())
                .andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.kind").value("QUESTION_CAPTURE"))
                .andExpect(jsonPath("$.applicationId").value(application.toString()))
                .andExpect(jsonPath("$.captureId").value(capture.toString()))
                .andExpect(jsonPath("$.pipelineVersion").value("capture-ocr-v1"))
                .andExpect(jsonPath("$.documentId").doesNotExist())
                .andExpect(jsonPath("$.reviewed").doesNotExist())
                .andExpect(jsonPath("$.failureCode").value(nullValue()))
                .andExpect(jsonPath("$.sourceHidden").value(false))
                .andReturn();
        String extractionId = com.jayway.jsonpath.JsonPath.read(created.getResponse().getContentAsString(), "$.id");

        mvc.perform(post(base + "/captures/" + capture + "/extractions")
                        .with(user).with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + requestId + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(extractionId));
        mvc.perform(get(base + "/extractions?captureId=" + capture + "&page=0&size=20").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(extractionId))
                .andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(get(base + "/extractions/" + extractionId + "/preview").with(user))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXTRACTION_NOT_READY"));
        mvc.perform(get("/api/extractions/" + extractionId).with(user))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("EXTRACTION_NOT_FOUND"));
        mvc.perform(post("/api/extractions/" + extractionId + "/review")
                        .with(user).with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"revision\":0,\"reviewed\":true}"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("EXTRACTION_NOT_FOUND"));

        String text = "가".repeat(2000) + "나";
        jdbc.update("""
                update content_extraction
                   set status='SUCCEEDED', extracted_text=?, char_count=?, page_count=null, completeness='UNVERIFIED',
                       warnings='["OCR_UNVERIFIED","LAYOUT_UNVERIFIED"]', finished_at=current_timestamp,
                       started_at=current_timestamp
                 where id=?
                """, text, text.length(), UUID.fromString(extractionId));
        mvc.perform(get(base + "/extractions/" + extractionId + "/preview?page=0&size=1").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.captureId").value(capture.toString()))
                .andExpect(jsonPath("$.documentVersionId").doesNotExist())
                .andExpect(jsonPath("$.items[0].text").value("가".repeat(2000)))
                .andExpect(jsonPath("$.totalElements").value(2));
        mvc.perform(get(base + "/extractions?page=0").with(user))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_EXTRACTION"));
    }

    private RequestPostProcessor linkedUser() {
        String subject = "capture-extraction-http-" + UUID.randomUUID();
        UUID id = identities.link("google", subject);
        testUsers.add(id);
        var token = new OidcIdToken("synthetic-test-token", Instant.now(), Instant.now().plusSeconds(60),
                Map.of("sub", subject, "name", "Test User"));
        var verified = new DefaultOidcUser(List.of(), token);
        var user = new LinkedOidcUser(id, verified);
        return SecurityMockMvcRequestPostProcessors.authentication(
                new OAuth2AuthenticationToken(user, user.getAuthorities(), "google"));
    }

    private UUID capture(UUID owner, UUID application, String name) {
        UUID file = UUID.randomUUID();
        jdbc.update("""
                insert into file_asset(id, owner_id, request_id, original_name, storage_key, status,
                    size_bytes, media_type, sha256, ready_at)
                values (?, ?, ?, ?, ?, 'READY', 128, ?, ?, current_timestamp)
                """, file, owner, UUID.randomUUID(), name, "store-" + file, CaptureImageMedia.PNG, SHA256);
        UUID capture = UUID.randomUUID();
        jdbc.update("""
                insert into question_capture(id, application_id, owner_id, file_asset_id, request_id, position)
                values (?, ?, ?, ?, ?, 1)
                """, capture, application, owner, file, UUID.randomUUID());
        jdbc.update("update job_application set preparation_revision=1 where id=?", application);
        return capture;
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
