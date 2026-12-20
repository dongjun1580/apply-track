package com.applytrack.integration;

import com.applytrack.auth.adapter.web.LinkedOidcUser;
import com.applytrack.auth.application.port.in.LinkExternalIdentity;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
class PreparationWorkflowHttpTests {
    private static final Path STORAGE = temporaryStorage();
    private static Path temporaryStorage() {
        try { return Files.createTempDirectory("applytrack-preparation-http-").toAbsolutePath().normalize(); }
        catch (java.io.IOException failure) { throw new ExceptionInInitializerError(failure); }
    }
    @DynamicPropertySource static void storage(DynamicPropertyRegistry properties) {
        properties.add("applytrack.files.root", STORAGE::toString);
    }
    @Autowired WebApplicationContext context;
    @Autowired LinkExternalIdentity identities;
    @Autowired JdbcTemplate jdbc;
    private MockMvc mvc;
    private final List<UUID> users = new ArrayList<>();
    private final JsonMapper json = JsonMapper.builder().build();

    @BeforeEach void setup() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }
    @AfterEach void cleanupOnlyOwnFixtures() {
        for (UUID owner : users) {
            jdbc.update("delete from question_capture where owner_id=?", owner);
            jdbc.update("delete from question where owner_id=?", owner);
            jdbc.update("delete from submitted_document where owner_id=?", owner);
            jdbc.update("delete from document_version where owner_id=?", owner);
            jdbc.update("delete from document where owner_id=?", owner);
            jdbc.update("delete from file_asset where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from external_identity where user_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }
    @AfterAll static void cleanupDedicatedStorage() throws Exception {
        try (var paths = Files.walk(STORAGE)) {
            for (var path : paths.sorted(java.util.Comparator.reverseOrder()).toList()) {
                if (!path.toAbsolutePath().normalize().startsWith(STORAGE)) throw new IllegalStateException();
                Files.deleteIfExists(path);
            }
        }
    }
    private RequestPostProcessor user() {
        String subject = "preparation-http-" + UUID.randomUUID();
        UUID id = identities.link("google", subject);
        users.add(id);
        var token = new OidcIdToken("synthetic", Instant.now(), Instant.now().plusSeconds(60), Map.of("sub", subject));
        var principal = new LinkedOidcUser(id, new DefaultOidcUser(List.of(), token));
        return authentication(new OAuth2AuthenticationToken(principal, principal.getAuthorities(), "google"));
    }
    private String application(RequestPostProcessor user) throws Exception {
        var saved = mvc.perform(post("/api/applications").with(user).with(csrf()).contentType("application/json")
                .content(json.writeValueAsString(Map.of("requestId", UUID.randomUUID(), "companyName", "Example",
                        "postingTitle", "Engineer", "deadline", Map.of("kind", "UNKNOWN")))))
                .andExpect(status().isCreated()).andReturn().getResponse();
        return json.readTree(saved.getContentAsString()).path("id").asText();
    }
    private Map<String, Object> question(UUID id, String prompt, boolean confirmed) {
        return Map.of("id", id, "prompt", prompt, "limitValue", 1000, "limitUnit", "CHARACTERS",
                "spacePolicy", "UNKNOWN", "confirmed", confirmed);
    }
    private String body(long revision, List<Map<String, Object>> questions) {
        return json.writeValueAsString(Map.of("revision", revision, "questions", questions));
    }

    @Test void actualCaptureUploadLinkQuestionSaveAndHideRetainOriginalBytes() throws Exception {
        var owner = user();
        String app = application(owner);
        String preparation = "/api/applications/" + app + "/preparation";
        byte[] png;
        var image = new java.awt.image.BufferedImage(3, 2, java.awt.image.BufferedImage.TYPE_INT_RGB);
        try (var out = new java.io.ByteArrayOutputStream()) {
            javax.imageio.ImageIO.write(image, "png", out);
            png = out.toByteArray();
        } finally { image.flush(); }
        var uploaded = mvc.perform(multipart("/api/files")
                .file(new MockMultipartFile("file", "문항.png", "text/plain", png))
                .param("requestId", UUID.randomUUID().toString()).with(owner).with(csrf()))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.mediaType").value("image/png"))
                .andReturn().getResponse();
        String file = json.readTree(uploaded.getContentAsString()).path("id").asText();
        UUID key = UUID.randomUUID();
        String input = json.writeValueAsString(Map.of("requestId", key, "fileId", file, "revision", 0));
        var linked = mvc.perform(post(preparation + "/captures").with(owner).with(csrf())
                .contentType("application/json").content(input)).andExpect(status().isCreated())
                .andExpect(jsonPath("$.preparation.revision").value(1)).andReturn().getResponse();
        String capture = json.readTree(linked.getContentAsString()).path("captureId").asText();
        mvc.perform(post(preparation + "/captures").with(owner).with(csrf()).contentType("application/json").content(input))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.captureId").value(capture))
                .andExpect(jsonPath("$.preparation.revision").value(1));
        mvc.perform(put(preparation + "/questions").with(owner).with(csrf()).contentType("application/json")
                .content(body(1, List.of(question(UUID.randomUUID(), "지원 동기를 작성해 주세요.", true)))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(2));
        mvc.perform(delete(preparation + "/captures/" + capture + "?revision=2").with(owner).with(csrf()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(3))
                .andExpect(jsonPath("$.captures").isEmpty()).andExpect(jsonPath("$.questions[0].confirmed").value(true));
        var download = mvc.perform(get("/api/files/" + file).with(owner)).andExpect(status().isOk()).andReturn();
        if (download.getRequest().isAsyncStarted()) download = mvc.perform(asyncDispatch(download)).andExpect(status().isOk()).andReturn();
        assertThat(download.getResponse().getContentAsByteArray()).isEqualTo(png);
        mvc.perform(post("/api/documents").with(owner).with(csrf()).contentType("application/json").content(
                json.writeValueAsString(Map.of("requestId", UUID.randomUUID(), "kind", "RESUME", "title", "잘못된 이미지", "fileId", file))))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_DOCUMENT"));
        mvc.perform(get("/api/applications/" + app).with(owner)).andExpect(jsonPath("$.revision").value(0))
                .andExpect(jsonPath("$.submissionStatus").value("PREPARING"));
    }

    @Test void questionConfirmationAndRetryPreserveIdentityAndSubmissionRecords() throws Exception {
        var owner = user();
        String app = application(owner);
        String path = "/api/applications/" + app + "/preparation";
        UUID questionId = UUID.randomUUID();
        var draft = List.of(question(questionId, "  지원 동기를 적어 주세요.  ", false));
        mvc.perform(get(path).with(owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(0))
                .andExpect(jsonPath("$.automaticExtractionAvailable").value(false))
                .andExpect(jsonPath("$.questions").isEmpty());
        mvc.perform(put(path + "/questions").with(owner).with(csrf()).contentType("application/json").content(body(0, draft)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(1))
                .andExpect(jsonPath("$.questions[0].id").value(questionId.toString()))
                .andExpect(jsonPath("$.questions[0].prompt").value("지원 동기를 적어 주세요."));
        mvc.perform(put(path + "/questions").with(owner).with(csrf()).contentType("application/json").content(body(0, draft)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(1));
        var confirmed = List.of(question(questionId, "지원 동기를 적어 주세요.", true));
        mvc.perform(put(path + "/questions").with(owner).with(csrf()).contentType("application/json").content(body(1, confirmed)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(2))
                .andExpect(jsonPath("$.questions[0].confirmed").value(true));
        mvc.perform(get("/api/applications/" + app).with(owner)).andExpect(jsonPath("$.revision").value(0))
                .andExpect(jsonPath("$.submissionStatus").value("PREPARING"));
        mvc.perform(post("/api/applications/" + app + "/submission").with(owner).with(csrf()).contentType("application/json")
                .content(json.writeValueAsString(Map.of("revision", 0, "submittedOn", LocalDate.now(ZoneId.of("Asia/Seoul")).toString()))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(1));
        mvc.perform(put(path + "/questions").with(owner).with(csrf()).contentType("application/json").content(body(1, confirmed)))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(2))
                .andExpect(jsonPath("$.submissionStatus").value("SUBMITTED"));
        mvc.perform(put(path + "/questions").with(owner).with(csrf()).contentType("application/json").content(body(2, draft)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("PREPARATION_CLOSED"));
        mvc.perform(get("/api/applications/" + app).with(owner)).andExpect(jsonPath("$.revision").value(1))
                .andExpect(jsonPath("$.submittedPosting.postingTitle").value("Engineer"));
    }

    @Test void wrongOwnerCsrfInvalidInputsAndForeignQuestionIdsCannotOverwritePreparation() throws Exception {
        var owner = user();
        var stranger = user();
        String app = application(owner);
        String second = application(owner);
        String path = "/api/applications/" + app + "/preparation";
        UUID id = UUID.randomUUID();
        var input = body(0, List.of(question(id, "첫 문항", false)));
        mvc.perform(put(path + "/questions").with(owner).contentType("application/json").content(input)).andExpect(status().isForbidden());
        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        mvc.perform(get(path).with(stranger)).andExpect(status().isNotFound());
        mvc.perform(put(path + "/questions").with(stranger).with(csrf()).contentType("application/json").content(input)).andExpect(status().isNotFound());
        mvc.perform(put(path + "/questions").with(owner).with(csrf()).contentType("application/json").content(input)).andExpect(status().isOk());
        mvc.perform(put("/api/applications/" + second + "/preparation/questions").with(owner).with(csrf())
                .contentType("application/json").content(input)).andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_PREPARATION"));
        var invalid = "{\"revision\":1,\"questions\":[{\"id\":\"" + id
                + "\",\"prompt\":\"missing confirmation\",\"limitUnit\":\"UNKNOWN\",\"spacePolicy\":\"UNKNOWN\"}]}";
        mvc.perform(put(path + "/questions").with(owner).with(csrf()).contentType("application/json").content(invalid))
                .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value("INVALID_PREPARATION"));
        mvc.perform(put(path + "/questions").with(owner).with(csrf()).contentType("application/json")
                .content(body(0, List.of(question(id, "stale edit", false)))))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("REVISION_CONFLICT"));
        mvc.perform(get(path).with(owner)).andExpect(jsonPath("$.revision").value(1))
                .andExpect(jsonPath("$.questions[0].prompt").value("첫 문항"));
        assertThat(jdbc.queryForObject("select count(*) from question where id=?", Integer.class, id)).isEqualTo(1);
    }
}
