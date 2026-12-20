package com.applytrack.integration;

import com.applytrack.auth.adapter.web.LinkedOidcUser;
import com.applytrack.auth.application.port.in.LinkExternalIdentity;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.authentication;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/** Real database and private filesystem; only the verified OIDC principal is synthetic. */
@SpringBootTest
class DocumentWorkflowHttpTests {
    private static final Path STORAGE;
    static {
        try { STORAGE = Files.createTempDirectory("applytrack-http-files-").toAbsolutePath().normalize(); }
        catch (java.io.IOException failure) { throw new ExceptionInInitializerError(failure); }
    }
    @DynamicPropertySource
    static void privateStorage(DynamicPropertyRegistry registry) {
        registry.add("applytrack.files.root", STORAGE::toString);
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
    @AfterEach void cleanupOwnedFixtures() {
        for (UUID owner : users) {
            jdbc.update("delete from submitted_document where owner_id=?", owner);
            jdbc.update("delete from document_version where owner_id=?", owner);
            jdbc.update("delete from document where owner_id=?", owner);
            jdbc.update("delete from file_asset where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from external_identity where user_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }
    @AfterAll static void cleanupOnlyDedicatedTemporaryStorage() throws Exception {
        try (var paths = Files.walk(STORAGE)) {
            for (Path path : paths.sorted(java.util.Comparator.reverseOrder()).toList()) {
                if (!path.toAbsolutePath().normalize().startsWith(STORAGE)) throw new IllegalStateException();
                Files.deleteIfExists(path);
            }
        }
    }
    private RequestPostProcessor user() {
        String subject = "document-http-" + UUID.randomUUID();
        UUID id = identities.link("google", subject);
        users.add(id);
        var token = new OidcIdToken("synthetic", Instant.now(), Instant.now().plusSeconds(60), Map.of("sub", subject));
        var principal = new LinkedOidcUser(id, new DefaultOidcUser(List.of(), token));
        return authentication(new OAuth2AuthenticationToken(principal, principal.getAuthorities(), "google"));
    }
    private byte[] pdf(String body) {
        return ("%PDF-1.7\n" + body + "\n%%EOF\n").getBytes(StandardCharsets.UTF_8);
    }
    private MockMultipartFile file(String name, byte[] bytes) {
        return new MockMultipartFile("file", name, "application/pdf", bytes);
    }
    private JsonNode upload(RequestPostProcessor user, String name, String content) throws Exception {
        return json.readTree(mvc.perform(multipart("/api/files").file(file(name, pdf(content)))
                .param("requestId", UUID.randomUUID().toString()).with(user).with(csrf()))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
    }
    private JsonNode createDocument(RequestPostProcessor user, String fileId, String kind) throws Exception {
        return create(user, "/api/documents", Map.of("requestId", UUID.randomUUID(), "kind", kind,
                "title", "기본 문서", "fileId", fileId));
    }
    private JsonNode create(RequestPostProcessor user, String path, Object body) throws Exception {
        return json.readTree(mvc.perform(post(path).with(user).with(csrf())
                .contentType("application/json").content(json.writeValueAsString(body)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString());
    }
    private String application(RequestPostProcessor user) throws Exception {
        return create(user, "/api/applications", Map.of("requestId", UUID.randomUUID(),
                "companyName", "Example", "postingTitle", "Engineer", "deadline", Map.of("kind", "UNKNOWN")))
                .path("id").asText();
    }
    private void confirm(RequestPostProcessor user, String app) throws Exception {
        mvc.perform(post("/api/applications/" + app + "/submission").with(user).with(csrf())
                .contentType("application/json").content(json.writeValueAsString(Map.of("revision", 0,
                        "submittedOn", LocalDate.now(ZoneId.of("Asia/Seoul")).toString()))))
                .andExpect(status().isOk());
    }

    @Test void originalSubmittedBytesSurviveLibraryReplacementAndHide() throws Exception {
        var owner = user();
        var stranger = user();
        JsonNode original = upload(owner, "이력서.pdf", "original resume");
        JsonNode document = createDocument(owner, original.path("id").asText(), "RESUME");
        String doc = document.path("id").asText();
        String version = document.path("latestVersion").path("id").asText();
        String app = application(owner);
        confirm(owner, app);
        UUID archiveRequest = UUID.randomUUID();
        var archiveInput = Map.of("requestId", archiveRequest, "kind", "RESUME", "documentVersionId", version);
        String archivePath = "/api/applications/" + app + "/submitted-documents";
        JsonNode archived = create(owner, archivePath, archiveInput);
        assertThat(create(owner, archivePath, archiveInput).path("id").asText()).isEqualTo(archived.path("id").asText());
        JsonNode newer = upload(owner, "새 이력서.pdf", "replacement resume");
        create(owner, "/api/documents/" + doc + "/versions", Map.of("requestId", UUID.randomUUID(),
                "revision", 0, "fileId", newer.path("id").asText()));
        mvc.perform(delete("/api/documents/" + doc).with(owner).with(csrf())).andExpect(status().isNoContent());
        mvc.perform(delete("/api/documents/" + doc).with(owner).with(csrf())).andExpect(status().isNoContent());
        mvc.perform(get("/api/documents/" + doc).with(owner)).andExpect(status().isNotFound());
        mvc.perform(get("/api/documents").with(owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get(archivePath).with(owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].documentVersionId").value(version))
                .andExpect(jsonPath("$.items[0].file.id").value(original.path("id").asText()));
        var download = mvc.perform(get("/api/files/" + original.path("id").asText()).with(owner))
                .andExpect(status().isOk()).andReturn();
        if (download.getRequest().isAsyncStarted()) download = mvc.perform(asyncDispatch(download)).andExpect(status().isOk()).andReturn();
        assertThat(download.getResponse().getContentAsByteArray()).isEqualTo(pdf("original resume"));
        assertThat(download.getResponse().getHeader("Content-Disposition")).startsWith("attachment;");
        assertThat(download.getResponse().getHeader("Cache-Control")).contains("no-store");
        assertThat(download.getResponse().getHeader("X-Content-Type-Options")).isEqualTo("nosniff");
        mvc.perform(get("/api/files/" + original.path("id").asText()).with(stranger)).andExpect(status().isNotFound());
        mvc.perform(get(archivePath).with(stranger)).andExpect(status().isNotFound());
        mvc.perform(get("/api/applications/" + app).with(owner))
                .andExpect(jsonPath("$.revision").value(1))
                .andExpect(jsonPath("$.submittedPosting.postingTitle").value("Engineer"));
    }

    @Test void directFinalUploadRequiresSubmittedApplicationAndStaysOutOfLibrary() throws Exception {
        var owner = user();
        String app = application(owner);
        JsonNode finalFile = upload(owner, "최종 자기소개서.pdf", "actual final");
        var input = Map.of("requestId", UUID.randomUUID(), "kind", "COVER_LETTER", "fileId", finalFile.path("id").asText());
        String path = "/api/applications/" + app + "/submitted-documents";
        mvc.perform(post(path).with(owner).with(csrf()).contentType("application/json").content(json.writeValueAsString(input)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("APPLICATION_NOT_SUBMITTED"));
        confirm(owner, app);
        JsonNode saved = create(owner, path, input);
        assertThat(saved.path("file").path("id").asText()).isEqualTo(finalFile.path("id").asText());
        mvc.perform(get("/api/documents").with(owner)).andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(get("/api/documents/" + saved.path("documentId").asText()).with(owner)).andExpect(status().isNotFound());
        mvc.perform(post(path).with(owner).with(csrf()).contentType("application/json").content(json.writeValueAsString(
                Map.of("requestId", UUID.randomUUID(), "kind", "COVER_LETTER", "fileId", finalFile.path("id").asText()))))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SUBMITTED_DOCUMENT_EXISTS"));
    }

    @Test void uploadRetryComparesActualBytesAndPrivateEndpointsRequireCsrfAndAuthentication() throws Exception {
        var owner = user();
        String request = UUID.randomUUID().toString();
        String id = json.readTree(mvc.perform(multipart("/api/files").file(file("resume.pdf", pdf("AAAA")))
                .param("requestId", request).with(owner).with(csrf())).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString()).path("id").asText();
        mvc.perform(multipart("/api/files").file(file("resume.pdf", pdf("AAAA"))).param("requestId", request).with(owner).with(csrf()))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.id").value(id));
        mvc.perform(multipart("/api/files").file(file("resume.pdf", pdf("BBBB"))).param("requestId", request).with(owner).with(csrf()))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("REQUEST_CONFLICT"));
        mvc.perform(multipart("/api/files").file(file("resume.pdf", pdf("AAAA")))
                .param("requestId", UUID.randomUUID().toString()).with(owner)).andExpect(status().isForbidden());
        mvc.perform(get("/api/files/" + id)).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/documents")).andExpect(status().isUnauthorized());
        mvc.perform(delete("/api/documents/" + UUID.randomUUID()).with(owner)).andExpect(status().isForbidden());
        assertThat(jdbc.queryForObject("select count(*) from file_asset where request_id=?", Long.class, UUID.fromString(request))).isEqualTo(1L);
    }
}
