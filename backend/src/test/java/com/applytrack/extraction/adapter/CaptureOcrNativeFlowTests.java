package com.applytrack.extraction.adapter;

import com.applytrack.auth.adapter.web.LinkedOidcUser;
import com.applytrack.auth.application.port.in.LinkExternalIdentity;
import com.applytrack.extraction.adapter.parser.LocalCaptureOcrProvider;
import com.applytrack.extraction.adapter.web.ExtractionRequestSizeFilter;
import com.applytrack.extraction.application.ExtractionWorker;
import com.applytrack.extraction.application.parser.CaptureOcrProvider;
import com.applytrack.extraction.domain.CaptureOcrLimits;
import com.applytrack.files.application.FileInfo;
import com.applytrack.files.application.FileOperations;
import com.applytrack.files.application.FileUpload;
import com.applytrack.preparation.application.CaptureInput;
import com.applytrack.preparation.application.PreparationOperations;
import com.applytrack.preparation.application.PreparationView;
import com.applytrack.preparation.application.QuestionInput;
import com.applytrack.preparation.application.ReplaceQuestionsInput;
import java.awt.Color;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.AfterAll;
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
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.nullValue;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "applytrack.extraction.polling-enabled=false",
        "applytrack.ocr.enabled=true"
})
class CaptureOcrNativeFlowTests {
    private static final Path STORAGE = temporaryStorage();
    private static final String LINE_ONE = "Support your application";
    private static final String LINE_TWO = "Backend Java Spring 2026";
    private static final List<String> EXPECTED_TOKENS = List.of(
            "support", "application", "backend", "java", "spring", "2026");

    private static Path temporaryStorage() {
        try {
            return Files.createTempDirectory("applytrack-capture-ocr-native-").toAbsolutePath().normalize();
        } catch (IOException failure) {
            throw new ExceptionInInitializerError(failure);
        }
    }

    @DynamicPropertySource
    static void storageRoot(DynamicPropertyRegistry registry) {
        registry.add("applytrack.files.root", STORAGE::toString);
    }

    @Autowired WebApplicationContext context;
    @Autowired LinkExternalIdentity identities;
    @Autowired ExtractionRequestSizeFilter sizeFilter;
    @Autowired FileOperations files;
    @Autowired PreparationOperations preparations;
    @Autowired ExtractionWorker worker;
    @Autowired CaptureOcrProvider ocr;
    @Autowired LocalCaptureOcrProvider nativeOcr;
    @Autowired JdbcTemplate jdbc;

    private final JsonMapper json = JsonMapper.builder().build();
    private MockMvc mvc;
    private final List<UUID> testUsers = new ArrayList<>();

    @BeforeEach
    void prepare() {
        mvc = MockMvcBuilders.webAppContextSetup(context)
                .addFilters(sizeFilter)
                .apply(springSecurity())
                .build();
        assertThat(ocr).isSameAs(nativeOcr);
        assertThat(ocr.available()).isTrue();
        assertThat(ocr.engine()).isEqualTo(CaptureOcrLimits.ENGINE);
    }

    @AfterEach
    void cleanupOwnedFixtures() {
        for (UUID owner : testUsers) {
            jdbc.update("delete from content_extraction where owner_id=?", owner);
            jdbc.update("delete from question_capture where owner_id=?", owner);
            jdbc.update("delete from question where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from file_asset where owner_id=?", owner);
            jdbc.update("delete from external_identity where user_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
        testUsers.clear();
    }

    @AfterAll
    static void cleanupDedicatedStorage() throws Exception {
        if (!STORAGE.getFileName().toString().startsWith("applytrack-capture-ocr-native-")) {
            throw new IllegalStateException("Refusing to delete storage that this test does not own");
        }
        try (var paths = Files.walk(STORAGE)) {
            for (Path path : paths.sorted(java.util.Comparator.reverseOrder()).toList()) {
                if (!path.toAbsolutePath().normalize().startsWith(STORAGE)) {
                    throw new IllegalStateException("Refusing to delete a path outside owned storage");
                }
                Files.deleteIfExists(path);
            }
        }
    }

    @Test
    void pngNativeOcrKeepsConfirmedQuestionsThenHideReplayAndReplacement() throws Exception {
        var ownerAuth = linkedUser();
        UUID owner = testUsers.getLast();
        UUID application = preparingApplication(owner);
        FileInfo png = upload(owner, "questions.png", englishImage("png"));
        UUID capture = preparations.addCapture(
                owner, application, new CaptureInput(UUID.randomUUID(), png.id(), 0L)).captureId();

        UUID questionId = UUID.randomUUID();
        PreparationView confirmed = preparations.replaceQuestions(owner, application, new ReplaceQuestionsInput(
                1L, List.of(new QuestionInput(
                        questionId, "지원 동기를 작성해 주세요.", 1000, "CHARACTERS", "UNKNOWN", true))));
        assertThat(confirmed.revision()).isEqualTo(2L);
        assertThat(confirmed.automaticExtractionAvailable()).isTrue();
        assertThat(confirmed.questions()).singleElement().satisfies(question -> {
            assertThat(question.id()).isEqualTo(questionId);
            assertThat(question.confirmed()).isTrue();
            assertThat(question.prompt()).isEqualTo("지원 동기를 작성해 주세요.");
        });

        String base = "/api/applications/" + application + "/preparation";
        mvc.perform(get(base).with(ownerAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.automaticExtractionAvailable").value(true))
                .andExpect(jsonPath("$.revision").value(2))
                .andExpect(jsonPath("$.questions[0].confirmed").value(true));

        UUID requestId = UUID.randomUUID();
        String extractionId = createExtraction(ownerAuth, base, capture, requestId, null, 202);
        mvc.perform(post(base + "/captures/" + capture + "/extractions")
                        .with(ownerAuth).with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + requestId + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(extractionId));

        runUntilTerminal(UUID.fromString(extractionId));

        String previewText = assertSucceededPreview(ownerAuth, base, extractionId, capture);
        assertExpectedTokens(previewText);
        assertQuestionsUnchanged(owner, application, questionId, 2L);

        preparations.hideCapture(owner, application, capture, 2L);
        mvc.perform(post(base + "/captures/" + capture + "/extractions")
                        .with(ownerAuth).with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + requestId + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(extractionId))
                .andExpect(jsonPath("$.sourceHidden").value(true))
                .andExpect(jsonPath("$.status").value("SUCCEEDED"));
        mvc.perform(get(base + "/extractions/" + extractionId).with(ownerAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.sourceHidden").value(true))
                .andExpect(jsonPath("$.status").value("SUCCEEDED"));
        assertThat(assertSucceededPreview(ownerAuth, base, extractionId, capture)).isEqualTo(previewText);

        FileInfo replacementFile = upload(owner, "replacement.jpg", englishImage("jpeg"));
        assertThat(replacementFile.id()).isNotEqualTo(png.id());
        UUID replacement = preparations.addCapture(
                owner, application, new CaptureInput(UUID.randomUUID(), replacementFile.id(), 3L)).captureId();
        assertThat(replacement).isNotEqualTo(capture);
        String replacementId = createExtraction(ownerAuth, base, replacement, UUID.randomUUID(), null, 202);
        runUntilTerminal(UUID.fromString(replacementId));
        assertExpectedTokens(assertSucceededPreview(ownerAuth, base, replacementId, replacement));

        mvc.perform(get(base + "/extractions/" + extractionId).with(ownerAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(extractionId))
                .andExpect(jsonPath("$.captureId").value(capture.toString()))
                .andExpect(jsonPath("$.file.id").value(png.id().toString()))
                .andExpect(jsonPath("$.sourceHidden").value(true))
                .andExpect(jsonPath("$.status").value("SUCCEEDED"));
        assertThat(assertSucceededPreview(ownerAuth, base, extractionId, capture)).isEqualTo(previewText);
        assertThat(preparations.get(owner, application).questions()).singleElement()
                .extracting(question -> question.confirmed())
                .isEqualTo(true);

        var strangerAuth = linkedUser();
        mvc.perform(get(base + "/extractions/" + extractionId).with(strangerAuth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
        mvc.perform(get(base + "/extractions/" + extractionId + "/preview").with(strangerAuth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
        mvc.perform(get("/api/extractions/" + extractionId).with(ownerAuth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("EXTRACTION_NOT_FOUND"));
        mvc.perform(get("/api/extractions/" + extractionId + "/preview").with(ownerAuth))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("EXTRACTION_NOT_FOUND"));
    }

    @Test
    void jpegNativeOcrReadsExpectedEnglishTokens() throws Exception {
        var ownerAuth = linkedUser();
        UUID owner = testUsers.getLast();
        UUID application = preparingApplication(owner);
        FileInfo jpeg = upload(owner, "questions.jpg", englishImage("jpeg"));
        UUID capture = preparations.addCapture(
                owner, application, new CaptureInput(UUID.randomUUID(), jpeg.id(), 0L)).captureId();
        String base = "/api/applications/" + application + "/preparation";
        String extractionId = createExtraction(ownerAuth, base, capture, UUID.randomUUID(), null, 202);

        runUntilTerminal(UUID.fromString(extractionId));

        assertExpectedTokens(assertSucceededPreview(ownerAuth, base, extractionId, capture));
        mvc.perform(get(base + "/extractions/" + extractionId).with(ownerAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.file.mediaType").value("image/jpeg"))
                .andExpect(jsonPath("$.engine").value(CaptureOcrLimits.ENGINE));
    }

    @Test
    void blankCaptureFailsWithoutPartialSuccessAndRetryReferencesOldJob() throws Exception {
        var ownerAuth = linkedUser();
        UUID owner = testUsers.getLast();
        UUID application = preparingApplication(owner);
        FileInfo blank = upload(owner, "blank.png", blankImage());
        UUID capture = preparations.addCapture(
                owner, application, new CaptureInput(UUID.randomUUID(), blank.id(), 0L)).captureId();
        String base = "/api/applications/" + application + "/preparation";
        UUID requestId = UUID.randomUUID();
        String failedId = createExtraction(ownerAuth, base, capture, requestId, null, 202);

        runUntilTerminal(UUID.fromString(failedId));

        mvc.perform(get(base + "/extractions/" + failedId).with(ownerAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FAILED"))
                .andExpect(jsonPath("$.failureCode").value("NO_EXTRACTABLE_TEXT"))
                .andExpect(jsonPath("$.charCount").value(nullValue()))
                .andExpect(jsonPath("$.completeness").value(nullValue()))
                .andExpect(jsonPath("$.warnings").isEmpty());
        mvc.perform(get(base + "/extractions/" + failedId + "/preview").with(ownerAuth))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EXTRACTION_NOT_READY"));
        assertThat(jdbc.queryForObject(
                "select extracted_text from content_extraction where id=?", String.class, UUID.fromString(failedId)))
                .isNull();
        assertThat(jdbc.queryForObject(
                "select char_count from content_extraction where id=?", Integer.class, UUID.fromString(failedId)))
                .isNull();

        UUID retryKey = UUID.randomUUID();
        var retried = mvc.perform(post(base + "/captures/" + capture + "/extractions")
                        .with(ownerAuth).with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + retryKey + "\",\"retryOf\":\"" + failedId + "\"}"))
                .andExpect(status().isAccepted())
                .andExpect(jsonPath("$.retryOf").value(failedId))
                .andExpect(jsonPath("$.status").value("QUEUED"))
                .andReturn();
        String retryId = json.readTree(retried.getResponse().getContentAsString()).path("id").asText();
        assertThat(retryId).isNotEqualTo(failedId);

        runUntilTerminal(UUID.fromString(retryId));

        mvc.perform(get(base + "/extractions/" + retryId).with(ownerAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FAILED"))
                .andExpect(jsonPath("$.failureCode").value("NO_EXTRACTABLE_TEXT"))
                .andExpect(jsonPath("$.retryOf").value(failedId))
                .andExpect(jsonPath("$.charCount").value(nullValue()));
        mvc.perform(get(base + "/extractions/" + failedId).with(ownerAuth))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("FAILED"))
                .andExpect(jsonPath("$.failureCode").value("NO_EXTRACTABLE_TEXT"));
        assertThat(jdbc.queryForObject(
                "select extracted_text from content_extraction where id=?", String.class, UUID.fromString(retryId)))
                .isNull();
    }

    private String createExtraction(
            RequestPostProcessor user,
            String base,
            UUID capture,
            UUID requestId,
            UUID retryOf,
            int expectedStatus
    ) throws Exception {
        String retryJson = retryOf == null ? "null" : "\"" + retryOf + "\"";
        MvcResult created = mvc.perform(post(base + "/captures/" + capture + "/extractions")
                        .with(user).with(csrf().asHeader())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"requestId\":\"" + requestId + "\",\"retryOf\":" + retryJson + "}"))
                .andExpect(status().is(expectedStatus))
                .andExpect(jsonPath("$.kind").value("QUESTION_CAPTURE"))
                .andExpect(jsonPath("$.captureId").value(capture.toString()))
                .andExpect(jsonPath("$.pipelineVersion").value(CaptureOcrLimits.PIPELINE_VERSION))
                .andExpect(jsonPath("$.engine").value(CaptureOcrLimits.ENGINE))
                .andReturn();
        return json.readTree(created.getResponse().getContentAsString()).path("id").asText();
    }

    private String assertSucceededPreview(
            RequestPostProcessor user,
            String base,
            String extractionId,
            UUID capture
    ) throws Exception {
        mvc.perform(get(base + "/extractions/" + extractionId).with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUCCEEDED"))
                .andExpect(jsonPath("$.failureCode").value(nullValue()))
                .andExpect(jsonPath("$.completeness").value("UNVERIFIED"))
                .andExpect(jsonPath("$.warnings[0]").value("OCR_UNVERIFIED"))
                .andExpect(jsonPath("$.warnings[1]").value("LAYOUT_UNVERIFIED"))
                .andExpect(jsonPath("$.charCount").isNumber());
        MvcResult preview = mvc.perform(get(base + "/extractions/" + extractionId + "/preview?page=0&size=20").with(user))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.captureId").value(capture.toString()))
                .andExpect(jsonPath("$.completeness").value("UNVERIFIED"))
                .andReturn();
        JsonNode items = json.readTree(preview.getResponse().getContentAsString()).path("items");
        StringBuilder text = new StringBuilder();
        for (int i = 0; i < items.size(); i++) {
            if (!text.isEmpty()) {
                text.append('\n');
            }
            text.append(items.get(i).path("text").asText());
        }
        assertThat(text.toString()).isNotBlank();
        return text.toString();
    }

    private void assertExpectedTokens(String previewText) {
        String normalized = previewText.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", " ");
        for (String token : EXPECTED_TOKENS) {
            assertThat(normalized).contains(token);
        }
    }

    private void assertQuestionsUnchanged(UUID owner, UUID application, UUID questionId, long revision) {
        PreparationView current = preparations.get(owner, application);
        assertThat(current.revision()).isEqualTo(revision);
        assertThat(current.questions()).singleElement().satisfies(question -> {
            assertThat(question.id()).isEqualTo(questionId);
            assertThat(question.prompt()).isEqualTo("지원 동기를 작성해 주세요.");
            assertThat(question.limitValue()).isEqualTo(1000);
            assertThat(question.limitUnit()).isEqualTo("CHARACTERS");
            assertThat(question.confirmed()).isTrue();
        });
        assertThat(jdbc.queryForObject(
                "select revision from job_application where id=?", Long.class, application)).isZero();
    }

    private void runUntilTerminal(UUID extractionId) {
        for (int attempt = 0; attempt < 8; attempt++) {
            String status = jdbc.queryForObject(
                    "select status from content_extraction where id=?", String.class, extractionId);
            if ("SUCCEEDED".equals(status) || "FAILED".equals(status)) {
                return;
            }
            worker.runOnce();
        }
        throw new AssertionError("Capture extraction did not reach a terminal status: " + extractionId);
    }

    private FileInfo upload(UUID owner, String name, byte[] content) {
        return files.upload(owner, new FileUpload(UUID.randomUUID(), name, new ByteArrayInputStream(content)));
    }

    private static byte[] englishImage(String format) throws IOException {
        BufferedImage image = new BufferedImage(1600, 420, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = image.createGraphics();
        try {
            graphics.setColor(Color.WHITE);
            graphics.fillRect(0, 0, image.getWidth(), image.getHeight());
            graphics.setColor(Color.BLACK);
            graphics.setFont(new Font(Font.SANS_SERIF, Font.BOLD, 56));
            graphics.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
            graphics.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            graphics.drawString(LINE_ONE, 64, 150);
            graphics.drawString(LINE_TWO, 64, 280);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            if (!ImageIO.write(image, format, out)) {
                throw new IOException("ImageIO writer unavailable: " + format);
            }
            return out.toByteArray();
        } finally {
            graphics.dispose();
            image.flush();
        }
    }

    private static byte[] blankImage() throws IOException {
        BufferedImage image = new BufferedImage(640, 240, BufferedImage.TYPE_INT_RGB);
        Graphics2D graphics = image.createGraphics();
        try {
            graphics.setColor(Color.WHITE);
            graphics.fillRect(0, 0, image.getWidth(), image.getHeight());
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            if (!ImageIO.write(image, "png", out)) {
                throw new IOException("ImageIO writer unavailable: png");
            }
            return out.toByteArray();
        } finally {
            graphics.dispose();
            image.flush();
        }
    }

    private RequestPostProcessor linkedUser() {
        String subject = "capture-ocr-native-" + UUID.randomUUID();
        UUID id = identities.link("google", subject);
        testUsers.add(id);
        var token = new OidcIdToken("synthetic-test-token", Instant.now(), Instant.now().plusSeconds(60),
                Map.of("sub", subject, "name", "Test User"));
        var verified = new DefaultOidcUser(List.of(), token);
        var user = new LinkedOidcUser(id, verified);
        return SecurityMockMvcRequestPostProcessors.authentication(
                new OAuth2AuthenticationToken(user, user.getAuthorities(), "google"));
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
