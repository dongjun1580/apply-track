package com.applytrack.files.adapter;

import com.applytrack.auth.adapter.web.LinkedOidcUser;
import com.applytrack.auth.application.port.in.LinkExternalIdentity;
import com.applytrack.files.FileFixtures;
import com.applytrack.files.application.ReadyFileQuery;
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
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
class FileHttpTests {
    @DynamicPropertySource
    static void storageRoot(DynamicPropertyRegistry registry) {
        registry.add("applytrack.files.root", () -> {
            try {
                return java.nio.file.Files.createTempDirectory("applytrack-file-http-").toString();
            } catch (Exception error) {
                throw new IllegalStateException(error);
            }
        });
    }

    @Autowired WebApplicationContext context;
    @Autowired LinkExternalIdentity identities;
    @Autowired JdbcTemplate jdbc;
    @Autowired ReadyFileQuery readyFiles;
    private MockMvc mvc;
    private final List<UUID> testUsers = new ArrayList<>();

    @BeforeEach
    void prepare() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }

    @AfterEach
    void cleanup() {
        for (UUID id : testUsers) {
            jdbc.update("delete from file_asset where owner_id=?", id);
            jdbc.update("delete from external_identity where user_id=?", id);
            jdbc.update("delete from app_user where id=?", id);
        }
    }

    @Test
    void uploadAndDownloadRoundTripExactBytesAndIgnoreDeclaredMime() throws Exception {
        var user = linkedUser();
        byte[] pdf = FileFixtures.pdf();
        UUID request = UUID.randomUUID();
        var uploaded = mvc.perform(multipart("/api/files")
                        .file(new MockMultipartFile("file", "이력서.pdf", "text/plain", pdf))
                        .param("requestId", request.toString())
                        .with(user).with(csrf()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.originalName").value("이력서.pdf"))
                .andExpect(jsonPath("$.mediaType").value("application/pdf"))
                .andExpect(jsonPath("$.size").value(pdf.length))
                .andExpect(jsonPath("$.storageKey").doesNotExist())
                .andReturn().getResponse();
        String id = JsonMapper.builder().build().readTree(uploaded.getContentAsString()).path("id").asText();
        assertThat(uploaded.getHeader("Location")).isEqualTo("/api/files/" + id);

        var download = mvc.perform(get("/api/files/" + id).with(user))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")))
                .andExpect(header().string("Content-Type", "application/pdf"))
                .andExpect(header().longValue("Content-Length", pdf.length))
                .andExpect(header().string("Content-Disposition", org.hamcrest.Matchers.containsString("filename*=UTF-8''")))
                .andReturn();
        if (download.getRequest().isAsyncStarted()) {
            download = mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch(download))
                    .andExpect(status().isOk()).andReturn();
        }
        var downloaded = download.getResponse();
        assertThat(downloaded.getContentAsByteArray()).isEqualTo(pdf);
        assertThat(downloaded.getContentAsString()).doesNotContain("/var/lib/apply-track/files");
        assertThat(readyFiles.requireReady(testUsers.getLast(), UUID.fromString(id)).id()).isEqualTo(UUID.fromString(id));
    }

    @Test
    void sameRetryReturnsTheSameIdAndDifferentSameLengthBytesConflict() throws Exception {
        var user = linkedUser();
        UUID request = UUID.randomUUID();
        byte[] firstBytes = FileFixtures.pdf("retry-aaaa");
        byte[] secondBytes = FileFixtures.pdf("retry-bbbb");
        assertThat(secondBytes.length).isEqualTo(firstBytes.length);
        String first = mvc.perform(multipart("/api/files")
                        .file(new MockMultipartFile("file", "resume.pdf", "application/pdf", firstBytes))
                        .param("requestId", request.toString())
                        .with(user).with(csrf()))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String id = JsonMapper.builder().build().readTree(first).path("id").asText();
        mvc.perform(multipart("/api/files")
                        .file(new MockMultipartFile("file", "resume.pdf", "application/pdf", firstBytes))
                        .param("requestId", request.toString())
                        .with(user).with(csrf()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value(id));
        mvc.perform(multipart("/api/files")
                        .file(new MockMultipartFile("file", "resume.pdf", "application/pdf", secondBytes))
                        .param("requestId", request.toString())
                        .with(user).with(csrf()))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("REQUEST_CONFLICT"));
    }

    @Test
    void ownersNotReadyAndValidationAreEnforced() throws Exception {
        var owner = linkedUser();
        var other = linkedUser();
        byte[] pdf = FileFixtures.pdf();
        String saved = mvc.perform(multipart("/api/files")
                        .file(new MockMultipartFile("file", "resume.pdf", "application/pdf", pdf))
                        .param("requestId", UUID.randomUUID().toString())
                        .with(owner).with(csrf()))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString();
        String id = JsonMapper.builder().build().readTree(saved).path("id").asText();
        mvc.perform(get("/api/files/" + id).with(other)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("FILE_NOT_FOUND"));
        mvc.perform(get("/api/files/" + id)).andExpect(status().isUnauthorized());
        mvc.perform(multipart("/api/files")
                        .file(new MockMultipartFile("file", "resume.pdf", "application/pdf", pdf))
                        .param("requestId", UUID.randomUUID().toString())
                        .with(owner))
                .andExpect(status().isForbidden());

        UUID uploading = UUID.randomUUID();
        jdbc.update("""
                insert into file_asset(id, owner_id, request_id, original_name, storage_key, status)
                values (?, ?, ?, 'pending.pdf', ?, 'UPLOADING')
                """, uploading, testUsers.getFirst(), UUID.randomUUID(), UUID.randomUUID().toString());
        mvc.perform(get("/api/files/" + uploading).with(owner)).andExpect(status().isNotFound());

        mvc.perform(multipart("/api/files")
                        .file(new MockMultipartFile("file", "resume.pdf", "application/pdf", new byte[0]))
                        .param("requestId", UUID.randomUUID().toString())
                        .with(owner).with(csrf()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_FILE"));
        mvc.perform(multipart("/api/files")
                        .file(new MockMultipartFile("file", "resume\r\n.pdf", "application/pdf", pdf))
                        .param("requestId", UUID.randomUUID().toString())
                        .with(owner).with(csrf()))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_FILE"));
        mvc.perform(multipart("/api/files")
                        .file(new MockMultipartFile("file", "notes.txt", "application/pdf", pdf))
                        .param("requestId", UUID.randomUUID().toString())
                        .with(owner).with(csrf()))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.code").value("UNSUPPORTED_FILE"));
        mvc.perform(multipart("/api/files")
                        .file(new MockMultipartFile("file", "resume.pdf", "application/pdf", "not-a-pdf".getBytes()))
                        .param("requestId", UUID.randomUUID().toString())
                        .with(owner).with(csrf()))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.code").value("UNSUPPORTED_FILE"));
        mvc.perform(multipart("/api/files")
                        .file(new MockMultipartFile("file", "resume.docx", "application/pdf", FileFixtures.incompleteDocx()))
                        .param("requestId", UUID.randomUUID().toString())
                        .with(owner).with(csrf()))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.code").value("UNSUPPORTED_FILE"));
        mvc.perform(multipart("/api/files")
                        .file(new MockMultipartFile("file", "resume.docx",
                                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                                FileFixtures.docx()))
                        .param("requestId", UUID.randomUUID().toString())
                        .with(owner).with(csrf()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.mediaType")
                        .value("application/vnd.openxmlformats-officedocument.wordprocessingml.document"));
        mvc.perform(multipart("/api/files")
                        .file(new MockMultipartFile("file", "capture.png", "image/png", FileFixtures.pngSignatureOnly()))
                        .param("requestId", UUID.randomUUID().toString())
                        .with(owner).with(csrf()))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.code").value("UNSUPPORTED_FILE"))
                .andExpect(jsonPath("$.detail").value("PDF, DOCX, PNG 또는 JPEG 파일만 올릴 수 있습니다."));
        mvc.perform(multipart("/api/files")
                        .file(new MockMultipartFile("file", "capture.jpg", "image/jpeg", FileFixtures.png()))
                        .param("requestId", UUID.randomUUID().toString())
                        .with(owner).with(csrf()))
                .andExpect(status().isUnsupportedMediaType())
                .andExpect(jsonPath("$.code").value("UNSUPPORTED_FILE"));
    }

    @Test
    void uploadAndDownloadPngAndJpegExactBytes() throws Exception {
        var owner = linkedUser();
        var other = linkedUser();
        byte[] png = FileFixtures.png();
        var uploaded = mvc.perform(multipart("/api/files")
                        .file(new MockMultipartFile("file", "문항.png", "application/octet-stream", png))
                        .param("requestId", UUID.randomUUID().toString())
                        .with(owner).with(csrf()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.originalName").value("문항.png"))
                .andExpect(jsonPath("$.mediaType").value("image/png"))
                .andExpect(jsonPath("$.size").value(png.length))
                .andExpect(jsonPath("$.storageKey").doesNotExist())
                .andReturn().getResponse();
        String pngId = JsonMapper.builder().build().readTree(uploaded.getContentAsString()).path("id").asText();
        assertDownloadedExact(owner, pngId, png, "image/png");
        mvc.perform(get("/api/files/" + pngId).with(other)).andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("FILE_NOT_FOUND"));
        mvc.perform(multipart("/api/files")
                        .file(new MockMultipartFile("file", "문항.png", "image/png", png))
                        .param("requestId", UUID.randomUUID().toString())
                        .with(owner))
                .andExpect(status().isForbidden());

        byte[] jpeg = FileFixtures.jpeg();
        var jpegUploaded = mvc.perform(multipart("/api/files")
                        .file(new MockMultipartFile("file", "문항.jpeg", "text/plain", jpeg))
                        .param("requestId", UUID.randomUUID().toString())
                        .with(owner).with(csrf()))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.originalName").value("문항.jpeg"))
                .andExpect(jsonPath("$.mediaType").value("image/jpeg"))
                .andExpect(jsonPath("$.size").value(jpeg.length))
                .andReturn().getResponse();
        String jpegId = JsonMapper.builder().build().readTree(jpegUploaded.getContentAsString()).path("id").asText();
        assertDownloadedExact(owner, jpegId, jpeg, "image/jpeg");
    }

    private void assertDownloadedExact(
            RequestPostProcessor user, String id, byte[] expected, String mediaType) throws Exception {
        var download = mvc.perform(get("/api/files/" + id).with(user))
                .andExpect(status().isOk())
                .andExpect(header().string("X-Content-Type-Options", "nosniff"))
                .andExpect(header().string("Cache-Control", org.hamcrest.Matchers.containsString("no-store")))
                .andExpect(header().string("Content-Type", mediaType))
                .andExpect(header().longValue("Content-Length", expected.length))
                .andExpect(header().string("Content-Disposition", org.hamcrest.Matchers.containsString("filename*=UTF-8''")))
                .andReturn();
        if (download.getRequest().isAsyncStarted()) {
            download = mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.asyncDispatch(download))
                    .andExpect(status().isOk()).andReturn();
        }
        assertThat(download.getResponse().getContentAsByteArray()).isEqualTo(expected);
    }

    private RequestPostProcessor linkedUser() {
        String subject = "file-http-" + UUID.randomUUID();
        UUID id = identities.link("google", subject);
        testUsers.add(id);
        var token = new OidcIdToken("synthetic-test-token", Instant.now(), Instant.now().plusSeconds(60),
                Map.of("sub", subject, "name", "Test User"));
        var verified = new DefaultOidcUser(List.of(), token);
        var user = new LinkedOidcUser(id, verified);
        return SecurityMockMvcRequestPostProcessors.authentication(
                new OAuth2AuthenticationToken(user, user.getAuthorities(), "google"));
    }
}
