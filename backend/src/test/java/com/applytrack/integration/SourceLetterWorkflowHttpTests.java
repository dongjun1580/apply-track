package com.applytrack.integration;

import com.applytrack.auth.adapter.web.LinkedOidcUser;
import com.applytrack.auth.application.port.in.LinkExternalIdentity;
import com.applytrack.extraction.application.ExtractionWorker;
import java.io.ByteArrayOutputStream;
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
import org.apache.poi.xwpf.usermodel.XWPFDocument;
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

@SpringBootTest(properties = "applytrack.extraction.polling-enabled=false")
class SourceLetterWorkflowHttpTests {
    private static final Path STORAGE = storageRoot();
    private static Path storageRoot() {
        try { return Files.createTempDirectory("applytrack-source-letter-http-").toAbsolutePath().normalize(); }
        catch (java.io.IOException failure) { throw new ExceptionInInitializerError(failure); }
    }
    @DynamicPropertySource static void storage(DynamicPropertyRegistry registry) {
        registry.add("applytrack.files.root", STORAGE::toString);
    }
    @Autowired WebApplicationContext context;
    @Autowired LinkExternalIdentity identities;
    @Autowired JdbcTemplate jdbc;
    @Autowired ExtractionWorker extractionWorker;
    private MockMvc mvc;
    private final JsonMapper json = JsonMapper.builder().build();
    private final List<UUID> users = new ArrayList<>();
    @BeforeEach void setup() {
        mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
    }
    @AfterEach void cleanupOnlyThisTestsFixtures() {
        for (UUID owner : users) {
            for (String table : List.of("content_extraction", "application_schedule", "review_task", "application_stage", "submitted_document", "letter_answer", "letter_input", "letter_version", "preparation_source",
                    "question_capture", "question", "document_version", "document", "file_asset", "job_application")) {
                jdbc.update("delete from " + table + " where owner_id=?", owner);
            }
            jdbc.update("delete from external_identity where user_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }
    @AfterAll static void cleanupDedicatedTemporaryStorage() throws Exception {
        try (var paths = Files.walk(STORAGE)) {
            for (var path : paths.sorted(java.util.Comparator.reverseOrder()).toList()) {
                if (!path.toAbsolutePath().normalize().startsWith(STORAGE)) throw new IllegalStateException();
                Files.deleteIfExists(path);
            }
        }
    }
    private RequestPostProcessor user() {
        String subject = "source-letter-http-" + UUID.randomUUID();
        UUID id = identities.link("google", subject);
        users.add(id);
        var token = new OidcIdToken("synthetic", Instant.now(), Instant.now().plusSeconds(60), Map.of("sub", subject));
        var principal = new LinkedOidcUser(id, new DefaultOidcUser(List.of(), token));
        return authentication(new OAuth2AuthenticationToken(principal, principal.getAuthorities(), "google"));
    }
    private JsonNode create(RequestPostProcessor user, String path, Object body) throws Exception {
        return json.readTree(mvc.perform(post(path).with(user).with(csrf()).contentType("application/json")
                .content(json.writeValueAsString(body))).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString());
    }
    private String application(RequestPostProcessor user) throws Exception {
        return create(user, "/api/applications", Map.of("requestId", UUID.randomUUID(), "companyName", "Example",
                "postingTitle", "Original posting", "jobDescription", "Original duties", "deadline", Map.of("kind", "UNKNOWN")))
                .path("id").asText();
    }
    private String upload(RequestPostProcessor user, String name, String content) throws Exception {
        byte[] bytes = ("%PDF-1.7\n" + content + "\n%%EOF\n").getBytes(StandardCharsets.UTF_8);
        return json.readTree(mvc.perform(multipart("/api/files").file(new MockMultipartFile("file", name, "application/pdf", bytes))
                .param("requestId", UUID.randomUUID().toString()).with(user).with(csrf()))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).path("id").asText();
    }
    private JsonNode document(RequestPostProcessor user, String file) throws Exception {
        return create(user, "/api/documents", Map.of("requestId", UUID.randomUUID(), "kind", "RESUME", "title", "기본 이력서", "fileId", file));
    }
    private byte[] docx(String text) throws Exception {
        try (var source = new XWPFDocument(); var out = new ByteArrayOutputStream()) {
            source.createParagraph().createRun().setText(text);
            source.write(out);
            return out.toByteArray();
        }
    }
    private String uploadDocx(RequestPostProcessor owner, byte[] bytes) throws Exception {
        return json.readTree(mvc.perform(multipart("/api/files")
                .file(new MockMultipartFile("file", "synthetic.docx",
                        "application/vnd.openxmlformats-officedocument.wordprocessingml.document", bytes))
                .param("requestId", UUID.randomUUID().toString()).with(owner).with(csrf()))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString()).path("id").asText();
    }

    @Test void realLocalParserKeepsTheExactSubmittedVersionAfterReplacementHideAndTrash() throws Exception {
        var owner = user();
        var stranger = user();
        byte[] original = docx("합성 원본 경력: 백엔드 개발과 데이터 처리");
        String file = uploadDocx(owner, original);
        JsonNode baseDocument = document(owner, file);
        String documentId = baseDocument.path("id").asText();
        String version = baseDocument.path("latestVersion").path("id").asText();
        String app = application(owner);
        String base = "/api/applications/" + app;
        sources(owner, app, 0, version, 1);
        UUID questionId = UUID.randomUUID();
        question(owner, app, questionId, 1, "지원 동기", true);
        String letter = create(owner, base + "/letters", Map.of("requestId", UUID.randomUUID(), "preparationRevision", 2))
                .path("id").asText();
        mvc.perform(post(base + "/letters/" + letter + "/confirmation").with(owner).with(csrf()).contentType("application/json")
                .content(confirmation(0, questionId, "보존 답변", true))).andExpect(status().isOk());
        mvc.perform(post(base + "/submission").with(owner).with(csrf()).contentType("application/json")
                .content(json.writeValueAsString(Map.of("revision", 0, "submittedOn", LocalDate.now(ZoneId.of("Asia/Seoul")).toString()))))
                .andExpect(status().isOk());
        String reference = create(owner, base + "/submitted-documents", Map.of("requestId", UUID.randomUUID(),
                "kind", "RESUME", "documentVersionId", version)).path("id").asText();
        String collection = "/api/document-versions/" + version + "/extractions";
        String request = json.writeValueAsString(Map.of("requestId", UUID.randomUUID()));
        String extraction = json.readTree(mvc.perform(post(collection).with(owner).with(csrf().asHeader())
                .contentType("application/json").content(request)).andExpect(status().isAccepted())
                .andReturn().getResponse().getContentAsString()).path("id").asText();
        String newerFile = uploadDocx(owner, docx("새 버전 내용은 이전 추출에 사용하면 안 됩니다"));
        create(owner, "/api/documents/" + documentId + "/versions", Map.of("requestId", UUID.randomUUID(),
                "fileId", newerFile, "revision", 0));
        mvc.perform(delete("/api/documents/" + documentId).with(owner).with(csrf().asHeader())).andExpect(status().isNoContent());
        extractionWorker.runOnce();
        String jobPath = "/api/extractions/" + extraction;
        mvc.perform(get(jobPath).with(owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("SUCCEEDED"))
                .andExpect(jsonPath("$.documentVersionId").value(version))
                .andExpect(jsonPath("$.file.id").value(file)).andExpect(jsonPath("$.engine").value("poi-6.0.1"))
                .andExpect(jsonPath("$.reviewed").value(false));
        String preview = mvc.perform(get(jobPath + "/preview").with(owner)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        assertThat(preview).contains("합성 원본 경력").doesNotContain("새 버전 내용");
        mvc.perform(get(jobPath).with(stranger)).andExpect(status().isNotFound());
        mvc.perform(post(collection).with(owner).with(csrf().asHeader()).contentType("application/json").content(request))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").value(extraction));
        for (int attempt = 0; attempt < 2; attempt++) {
            mvc.perform(post(jobPath + "/review").with(owner).with(csrf().asHeader()).contentType("application/json")
                    .content("{\"revision\":0,\"reviewed\":true}"))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(1));
        }
        mvc.perform(get(base).with(owner)).andExpect(jsonPath("$.revision").value(1));
        mvc.perform(get(prep(app)).with(owner)).andExpect(jsonPath("$.revision").value(2));
        mvc.perform(delete(base + "?revision=1").with(owner).with(csrf().asHeader())).andExpect(status().isNoContent());
        mvc.perform(get(base + "/submitted-documents").with(owner)).andExpect(status().isNotFound());
        mvc.perform(get(jobPath).with(owner)).andExpect(status().isOk()).andExpect(jsonPath("$.reviewed").value(true));
        mvc.perform(post(base + "/restore").with(owner).with(csrf().asHeader()).contentType("application/json")
                .content("{\"revision\":2}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(3));
        mvc.perform(get(base + "/submitted-documents").with(owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(reference))
                .andExpect(jsonPath("$.items[0].documentVersionId").value(version))
                .andExpect(jsonPath("$.items[0].file.id").value(file));
        mvc.perform(get(base + "/letters/" + letter).with(owner)).andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.inputs[0].file.id").value(file));
        var download = mvc.perform(get("/api/files/" + file).with(owner)).andExpect(request().asyncStarted()).andReturn();
        assertThat(mvc.perform(asyncDispatch(download)).andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray())
                .isEqualTo(original);
    }
    private String prep(String app) { return "/api/applications/" + app + "/preparation"; }
    private void sources(RequestPostProcessor owner, String app, long revision, String version, long expected) throws Exception {
        mvc.perform(put(prep(app) + "/sources").with(owner).with(csrf()).contentType("application/json").content(json.writeValueAsString(
                Map.of("revision", revision, "sources", List.of(Map.of("kind", "RESUME", "documentVersionId", version))))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(expected));
    }
    private void question(RequestPostProcessor owner, String app, UUID id, long revision, String prompt, boolean confirmed) throws Exception {
        mvc.perform(put(prep(app) + "/questions").with(owner).with(csrf()).contentType("application/json").content(json.writeValueAsString(
                Map.of("revision", revision, "questions", List.of(Map.of("id", id, "prompt", prompt,
                        "limitValue", 10, "limitUnit", "CHARACTERS", "spacePolicy", "INCLUDED", "confirmed", confirmed))))))
                .andExpect(status().isOk());
    }
    private String answers(long revision, UUID question, String text) {
        return json.writeValueAsString(Map.of("revision", revision, "answers", List.of(Map.of("questionId", question, "text", text))));
    }

    private String confirmation(long revision, UUID question, String text, boolean reviewed) {
        return json.writeValueAsString(Map.of("revision", revision, "answers", List.of(Map.of("questionId", question, "text", text)),
                "reviewed", reviewed, "siteLimitsReviewed", reviewed));
    }

    @Test void editingAndReversibleTrashPreserveFilesConfirmedLettersAndSubmittedSnapshots() throws Exception {
        var owner = user();
        var registration = Map.of("requestId", UUID.randomUUID(), "companyName", "Original company",
                "postingTitle", "Original title", "jobDescription", "Original duties", "deadline", Map.of("kind", "UNKNOWN"));
        String app = create(owner, "/api/applications", registration).path("id").asText();
        String base = "/api/applications/" + app;
        String file = upload(owner, "preserved.pdf", "preserved resume");
        String version = document(owner, file).path("latestVersion").path("id").asText();
        sources(owner, app, 0, version, 1);
        UUID questionId = UUID.randomUUID();
        question(owner, app, questionId, 1, "당시 문항", true);
        String letterId = create(owner, base + "/letters", Map.of("requestId", UUID.randomUUID(), "preparationRevision", 2))
                .path("id").asText();
        String letterPath = base + "/letters/" + letterId;
        mvc.perform(post(letterPath + "/confirmation").with(owner).with(csrf()).contentType("application/json")
                .content(confirmation(0, questionId, "보존 답변", true))).andExpect(status().isOk());
        mvc.perform(post(base + "/submission").with(owner).with(csrf()).contentType("application/json")
                .content(json.writeValueAsString(Map.of("revision", 0, "submittedOn", LocalDate.now(ZoneId.of("Asia/Seoul")).toString()))))
                .andExpect(status().isOk());
        String resumeReference = create(owner, base + "/submitted-documents", Map.of("requestId", UUID.randomUUID(),
                "kind", "RESUME", "documentVersionId", version)).path("id").asText();
        String letterReference = create(owner, base + "/submitted-documents", Map.of("requestId", UUID.randomUUID(),
                "kind", "COVER_LETTER", "letterVersionId", letterId)).path("id").asText();
        String firstStage = create(owner, base + "/stages", Map.of("requestId", UUID.randomUUID(),
                "kind", "INTERVIEW", "title", "1차 면접", "result", "PASSED")).path("id").asText();
        String secondStage = create(owner, base + "/stages", Map.of("requestId", UUID.randomUUID(),
                "kind", "INTERVIEW", "title", "2차 면접", "result", "UNKNOWN")).path("id").asText();
        String scheduleId = create(owner, base + "/schedules", Map.ofEntries(
                Map.entry("requestId", UUID.randomUUID()), Map.entry("stageId", secondStage),
                Map.entry("title", "면접 안내"), Map.entry("startsAt", "2030-01-10T10:30:45.123456+09:00"),
                Map.entry("timeZone", "Asia/Seoul"), Map.entry("location", "서울"),
                Map.entry("joinUrl", "https://example.com/interview"), Map.entry("materials", "제출 이력서"),
                Map.entry("notes", "공고와 실제 제출 서류 확인"), Map.entry("status", "PLANNED")))
                .path("id").asText();
        String taskId = create(owner, base + "/tasks", Map.of("requestId", UUID.randomUUID(),
                "title", "결과 확인", "linkUrl", "https://example.com/result", "notes", "안내 확인", "status", "OPEN"))
                .path("id").asText();
        mvc.perform(put(base + "/tasks/" + taskId).with(owner).with(csrf().asHeader()).contentType("application/json")
                .content(json.writeValueAsString(Map.of("revision", 0, "title", "결과 확인", "linkUrl", "https://example.com/result",
                        "notes", "안내 확인", "status", "COMPLETED"))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.completedAt").isNotEmpty());
        mvc.perform(get(base + "/progress").with(owner)).andExpect(jsonPath("$.overallStatus").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.revision").value(0));
        mvc.perform(put(base + "/stages/" + secondStage).with(owner).with(csrf().asHeader()).contentType("application/json")
                .content(json.writeValueAsString(Map.of("revision", 0, "kind", "INTERVIEW", "title", "2차 면접", "result", "FAILED"))))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(1));
        mvc.perform(get(base + "/progress").with(owner)).andExpect(jsonPath("$.overallStatus").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.revision").value(0));
        mvc.perform(put(base + "/progress").with(owner).with(csrf().asHeader()).contentType("application/json")
                .content("{\"revision\":0,\"overallStatus\":\"FINAL_FAILED\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(1));
        mvc.perform(get(base).with(owner)).andExpect(jsonPath("$.revision").value(1));
        String edit = json.writeValueAsString(Map.of("revision", 1, "companyName", "Changed company", "postingTitle", "Changed title",
                "jobDescription", "Changed duties", "memo", "Changed memo", "deadline", Map.of("kind", "OPEN")));
        mvc.perform(put(base).with(owner).with(csrf()).contentType("application/json").content(edit))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(2))
                .andExpect(jsonPath("$.companyName").value("Changed company"))
                .andExpect(jsonPath("$.submissionStatus").value("SUBMITTED"))
                .andExpect(jsonPath("$.submittedPosting.companyName").value("Original company"));
        mvc.perform(put(base).with(owner).with(csrf()).contentType("application/json").content(edit))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(2));
        assertThat(create(owner, "/api/applications", registration).path("id").asText()).isEqualTo(app);
        mvc.perform(get(letterPath).with(owner)).andExpect(jsonPath("$.posting.companyName").value("Original company"))
                .andExpect(jsonPath("$.answers[0].prompt").value("당시 문항"))
                .andExpect(jsonPath("$.answers[0].text").value("보존 답변"));
        mvc.perform(delete(base + "?revision=2").with(owner).with(csrf().asHeader())).andExpect(status().isNoContent());
        for (String suffix : List.of("", "/letters", "/letters/" + letterId, "/preparation", "/preparation/sources", "/submitted-documents", "/progress", "/stages", "/schedules", "/tasks")) {
            mvc.perform(get(base + suffix).with(owner)).andExpect(status().isNotFound());
        }
        mvc.perform(post("/api/applications").with(owner).with(csrf()).contentType("application/json")
                .content(json.writeValueAsString(registration))).andExpect(status().isNotFound());
        JsonNode trash = json.readTree(mvc.perform(get("/api/applications/trash").with(owner))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        assertThat(trash.path("items").size()).isEqualTo(1);
        assertThat(trash.path("items").get(0).path("id").asText()).isEqualTo(app);
        assertThat(trash.path("items").get(0).path("revision").asLong()).isEqualTo(3);
        String trashedAt = trash.path("items").get(0).path("trashedAt").asText();
        mvc.perform(delete(base + "?revision=0").with(owner).with(csrf().asHeader())).andExpect(status().isNoContent());
        mvc.perform(get("/api/applications/trash").with(owner)).andExpect(jsonPath("$.items[0].revision").value(3))
                .andExpect(jsonPath("$.items[0].trashedAt").value(trashedAt));
        mvc.perform(post(base + "/restore").with(owner).with(csrf()).contentType("application/json").content("{\"revision\":0}"))
                .andExpect(status().isConflict());
        mvc.perform(post(base + "/restore").with(owner).with(csrf()).contentType("application/json").content("{\"revision\":3}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(4))
                .andExpect(jsonPath("$.submittedPosting.postingTitle").value("Original title"));
        mvc.perform(post(base + "/restore").with(owner).with(csrf()).contentType("application/json").content("{\"revision\":3}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(4));
        mvc.perform(get(base).with(owner)).andExpect(jsonPath("$.postingTitle").value("Changed title"));
        mvc.perform(get(base + "/progress").with(owner)).andExpect(jsonPath("$.overallStatus").value("FINAL_FAILED"))
                .andExpect(jsonPath("$.revision").value(1));
        mvc.perform(get(base + "/schedules").with(owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(scheduleId))
                .andExpect(jsonPath("$.items[0].stageId").value(secondStage))
                .andExpect(jsonPath("$.items[0].status").value("PLANNED"))
                .andExpect(jsonPath("$.items[0].revision").value(0));
        mvc.perform(get(base + "/tasks").with(owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(taskId))
                .andExpect(jsonPath("$.items[0].status").value("COMPLETED"))
                .andExpect(jsonPath("$.items[0].revision").value(1));
        String upcoming = mvc.perform(get("/api/schedules/upcoming?size=20").with(owner))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(upcoming).contains(scheduleId).contains("Changed company");
        mvc.perform(get(base + "/stages").with(owner)).andExpect(jsonPath("$.totalElements").value(2))
                .andExpect(jsonPath("$.items[0].id").value(firstStage)).andExpect(jsonPath("$.items[0].result").value("PASSED"))
                .andExpect(jsonPath("$.items[1].id").value(secondStage)).andExpect(jsonPath("$.items[1].result").value("FAILED"))
                .andExpect(jsonPath("$.items[1].revision").value(1));
        mvc.perform(get(prep(app)).with(owner)).andExpect(jsonPath("$.revision").value(2));
        mvc.perform(get(prep(app) + "/sources").with(owner)).andExpect(jsonPath("$.sources[0].documentVersionId").value(version));
        mvc.perform(get(letterPath).with(owner)).andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.inputs[0].file.id").value(file)).andExpect(jsonPath("$.answers[0].text").value("보존 답변"));
        JsonNode submitted = json.readTree(mvc.perform(get(base + "/submitted-documents").with(owner))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        List<String> referenceIds = new ArrayList<>();
        submitted.path("items").forEach(item -> referenceIds.add(item.path("id").asText()));
        assertThat(referenceIds).containsExactlyInAnyOrder(resumeReference, letterReference);
        var download = mvc.perform(get("/api/files/" + file).with(owner)).andExpect(request().asyncStarted()).andReturn();
        byte[] downloaded = mvc.perform(asyncDispatch(download)).andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(new String(downloaded, StandardCharsets.UTF_8)).isEqualTo("%PDF-1.7\npreserved resume\n%%EOF\n");
        mvc.perform(get("/api/applications/trash").with(owner)).andExpect(jsonPath("$.totalElements").value(0));
    }

    @Test void confirmedLetterForkAndActualSubmissionKeepExactContentAndSeparateRevisions() throws Exception {
        var owner = user();
        var stranger = user();
        String app = application(owner);
        UUID questionId = UUID.randomUUID();
        question(owner, app, questionId, 0, "확인한 문항", true);
        String base = "/api/applications/" + app;
        String letters = base + "/letters";
        String letterId = create(owner, letters, Map.of("requestId", UUID.randomUUID(), "preparationRevision", 1)).path("id").asText();
        String detail = letters + "/" + letterId;
        String good = confirmation(0, questionId, "가😀\r\n답변", true);
        mvc.perform(post(detail + "/confirmation").with(owner).contentType("application/json").content(good))
                .andExpect(status().isForbidden());
        mvc.perform(post(detail + "/confirmation").with(stranger).with(csrf()).contentType("application/json").content(good))
                .andExpect(status().isNotFound());
        mvc.perform(post(detail + "/confirmation").with(owner).with(csrf()).contentType("application/json")
                .content(confirmation(0, questionId, "너무긴답변입니다열글자를넘습니다", true)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("ANSWER_LIMIT_EXCEEDED"));
        mvc.perform(post(detail + "/confirmation").with(owner).with(csrf()).contentType("application/json")
                .content(confirmation(0, questionId, "답변", false))).andExpect(status().isBadRequest());
        mvc.perform(get(detail).with(owner)).andExpect(jsonPath("$.status").value("DRAFT"))
                .andExpect(jsonPath("$.revision").value(0)).andExpect(jsonPath("$.answers[0].text").value(""));
        mvc.perform(post(detail + "/confirmation").with(owner).with(csrf()).contentType("application/json").content(good))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.confirmedAt").isNotEmpty()).andExpect(jsonPath("$.revision").value(1))
                .andExpect(jsonPath("$.answers[0].text").value("가😀\n답변"));
        mvc.perform(get(base).with(owner)).andExpect(jsonPath("$.submissionStatus").value("PREPARING"))
                .andExpect(jsonPath("$.revision").value(0));
        mvc.perform(get(prep(app)).with(owner)).andExpect(jsonPath("$.revision").value(1));
        mvc.perform(put(detail + "/answers").with(owner).with(csrf()).contentType("application/json")
                .content(answers(1, questionId, "변경"))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("LETTER_CONFIRMED"));
        UUID forkRequest = UUID.randomUUID();
        JsonNode fork = create(owner, detail + "/fork", Map.of("requestId", forkRequest));
        String forkId = fork.path("id").asText();
        assertThat(forkId).isNotEqualTo(letterId);
        assertThat(fork.path("parentLetterId").asText()).isEqualTo(letterId);
        assertThat(fork.path("status").asText()).isEqualTo("DRAFT");
        assertThat(fork.path("answers").get(0).path("text").asText()).isEqualTo("가😀\n답변");
        assertThat(create(owner, detail + "/fork", Map.of("requestId", forkRequest)).path("id").asText()).isEqualTo(forkId);
        mvc.perform(post(letters).with(owner).with(csrf()).contentType("application/json")
                .content(json.writeValueAsString(Map.of("requestId", forkRequest, "preparationRevision", 1))))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("REQUEST_CONFLICT"));
        String submitted = base + "/submitted-documents";
        var link = Map.of("requestId", UUID.randomUUID(), "kind", "COVER_LETTER", "letterVersionId", letterId);
        mvc.perform(post(submitted).with(owner).with(csrf()).contentType("application/json").content(json.writeValueAsString(link)))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("APPLICATION_NOT_SUBMITTED"));
        mvc.perform(post(base + "/submission").with(owner).with(csrf()).contentType("application/json")
                .content(json.writeValueAsString(Map.of("revision", 0, "submittedOn", LocalDate.now(ZoneId.of("Asia/Seoul")).toString()))))
                .andExpect(status().isOk());
        mvc.perform(post(submitted).with(owner).with(csrf()).contentType("application/json")
                .content(json.writeValueAsString(Map.of("requestId", UUID.randomUUID(), "kind", "COVER_LETTER", "letterVersionId", forkId))))
                .andExpect(status().isConflict());
        JsonNode saved = create(owner, submitted, link);
        assertThat(saved.path("letterVersionId").asText()).isEqualTo(letterId);
        assertThat(saved.path("file").isNull()).isTrue();
        assertThat(create(owner, submitted, link).path("id").asText()).isEqualTo(saved.path("id").asText());
        mvc.perform(get(submitted).with(owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].letterVersionId").value(letterId));
        mvc.perform(post(detail + "/confirmation").with(owner).with(csrf()).contentType("application/json").content(good))
                .andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(1));
        mvc.perform(post(detail + "/fork").with(owner).with(csrf()).contentType("application/json")
                .content(json.writeValueAsString(Map.of("requestId", UUID.randomUUID())))).andExpect(status().isConflict());
        assertThat(create(owner, detail + "/fork", Map.of("requestId", forkRequest)).path("id").asText()).isEqualTo(forkId);
        mvc.perform(get(detail).with(owner)).andExpect(jsonPath("$.answers[0].text").value("가😀\n답변"))
                .andExpect(jsonPath("$.status").value("CONFIRMED"));
    }

    @Test void selectedVersionAndLetterInputsStayFixedAfterCurrentPreparationChanges() throws Exception {
        var owner = user();
        String app = application(owner);
        String file = upload(owner, "original.pdf", "original resume");
        JsonNode document = document(owner, file);
        String doc = document.path("id").asText();
        String firstVersion = document.path("latestVersion").path("id").asText();
        sources(owner, app, 0, firstVersion, 1);
        UUID questionId = UUID.randomUUID();
        question(owner, app, questionId, 1, "기존 문항", true);
        String path = "/api/applications/" + app + "/letters";
        UUID request = UUID.randomUUID();
        var creation = Map.of("requestId", request, "preparationRevision", 2);
        JsonNode letter = create(owner, path, creation);
        String letterId = letter.path("id").asText();
        assertThat(letter.path("origin").asText()).isEqualTo("MANUAL");
        assertThat(letter.path("answers").get(0).path("text").asText()).isEmpty();
        assertThat(letter.path("inputs").get(0).path("documentVersionId").asText()).isEqualTo(firstVersion);
        String nextFile = upload(owner, "replacement.pdf", "replacement resume");
        JsonNode version = create(owner, "/api/documents/" + doc + "/versions",
                Map.of("requestId", UUID.randomUUID(), "fileId", nextFile, "revision", 0));
        String nextVersion = version.path("version").path("id").asText();
        mvc.perform(get(prep(app) + "/sources").with(owner)).andExpect(jsonPath("$.sources[0].documentVersionId").value(firstVersion));
        sources(owner, app, 2, nextVersion, 3);
        question(owner, app, questionId, 3, "나중에 수정한 문항", true);
        mvc.perform(delete("/api/documents/" + doc).with(owner).with(csrf().asHeader())).andExpect(status().isNoContent());
        mvc.perform(get(prep(app) + "/sources").with(owner)).andExpect(jsonPath("$.sources[0].inLibrary").value(false));
        sources(owner, app, 0, nextVersion, 4);
        assertThat(create(owner, path, creation).path("id").asText()).isEqualTo(letterId);
        mvc.perform(get("/api/applications/" + app).with(owner)).andExpect(jsonPath("$.revision").value(0));
        jdbc.update("update job_application set posting_title=?,revision=revision+1 where id=?", "New posting", UUID.fromString(app));
        mvc.perform(get(path + "/" + letterId).with(owner)).andExpect(status().isOk())
                .andExpect(jsonPath("$.posting.postingTitle").value("Original posting"))
                .andExpect(jsonPath("$.answers[0].prompt").value("기존 문항"))
                .andExpect(jsonPath("$.inputs[0].documentVersionId").value(firstVersion))
                .andExpect(jsonPath("$.inputs[0].file.id").value(file));
        String text = "  직접 작성한 답변입니다.\n다음 줄도 보존합니다.  ";
        mvc.perform(put(path + "/" + letterId + "/answers").with(owner).with(csrf()).contentType("application/json")
                .content(answers(0, questionId, text))).andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(1)).andExpect(jsonPath("$.answers[0].text").value(text));
        mvc.perform(put(path + "/" + letterId + "/answers").with(owner).with(csrf()).contentType("application/json")
                .content(answers(0, questionId, text.replace("\n", "\r\n")))).andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(1));
        mvc.perform(get(path).with(owner)).andExpect(status().isOk()).andExpect(jsonPath("$.items[0].answers").doesNotExist())
                .andExpect(jsonPath("$.items[0].posting").doesNotExist());
        mvc.perform(post("/api/applications/" + app + "/submission").with(owner).with(csrf()).contentType("application/json")
                .content(json.writeValueAsString(Map.of("revision", 1, "submittedOn", LocalDate.now(ZoneId.of("Asia/Seoul")).toString()))))
                .andExpect(status().isOk());
        mvc.perform(put(path + "/" + letterId + "/answers").with(owner).with(csrf()).contentType("application/json")
                .content(answers(0, questionId, text))).andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(1));
        mvc.perform(put(path + "/" + letterId + "/answers").with(owner).with(csrf()).contentType("application/json")
                .content(answers(1, questionId, "변경 시도"))).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PREPARATION_CLOSED"));
    }

    @Test void privateSourceAndLetterApisRequireOwnershipCsrfAndConfirmedQuestions() throws Exception {
        var owner = user();
        var stranger = user();
        String app = application(owner);
        String second = application(owner);
        String path = "/api/applications/" + app + "/letters";
        UUID request = UUID.randomUUID();
        String body = json.writeValueAsString(Map.of("requestId", request, "preparationRevision", 0));
        mvc.perform(post(path).with(owner).contentType("application/json").content(body)).andExpect(status().isForbidden());
        mvc.perform(get(path)).andExpect(status().isUnauthorized());
        mvc.perform(get(prep(app) + "/sources").with(stranger)).andExpect(status().isNotFound());
        mvc.perform(post(path).with(owner).with(csrf()).contentType("application/json").content(body))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("QUESTIONS_NOT_CONFIRMED"));
        UUID question = UUID.randomUUID();
        question(owner, app, question, 0, "직접 확인할 문항", false);
        mvc.perform(post(path).with(owner).with(csrf()).contentType("application/json")
                .content(json.writeValueAsString(Map.of("requestId", request, "preparationRevision", 1))))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("QUESTIONS_NOT_CONFIRMED"));
        question(owner, app, question, 1, "직접 확인할 문항", true);
        JsonNode letter = create(owner, path, Map.of("requestId", request, "preparationRevision", 2));
        String detail = path + "/" + letter.path("id").asText();
        mvc.perform(get(detail).with(stranger)).andExpect(status().isNotFound());
        mvc.perform(get("/api/applications/" + second + "/letters/" + letter.path("id").asText()).with(owner))
                .andExpect(status().isNotFound());
        mvc.perform(put(detail + "/answers").with(owner).with(csrf()).contentType("application/json")
                .content(answers(0, UUID.randomUUID(), "타 문항"))).andExpect(status().isBadRequest());
        mvc.perform(get(detail).with(owner)).andExpect(jsonPath("$.revision").value(0))
                .andExpect(jsonPath("$.answers[0].text").value(""));
    }
}
