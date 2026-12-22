package com.applytrack.extraction.adapter;

import com.applytrack.auth.adapter.web.LinkedOidcUser;
import com.applytrack.auth.application.port.in.LinkExternalIdentity;
import com.applytrack.extraction.adapter.web.ExtractionRequestSizeFilter;
import com.applytrack.extraction.application.CaptureExtractionOperations;
import com.applytrack.extraction.application.CaptureHistoryItem;
import com.applytrack.extraction.application.ExtractionFailure;
import com.applytrack.preparation.domain.CaptureImageMedia;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.client.authentication.OAuth2AuthenticationToken;
import org.springframework.security.oauth2.core.oidc.OidcIdToken;
import org.springframework.security.oauth2.core.oidc.user.DefaultOidcUser;
import org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties = {
        "applytrack.extraction.polling-enabled=false",
        "applytrack.extraction.enabled=false"
})
@Import({FakeDocumentTextParserConfiguration.class, FakeCaptureOcrProviderConfiguration.class})
class CaptureHistoryHttpTests {
    private static final String SHA256 = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    private static final String FINGERPRINT = "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb";
    private static final String RAW_OCR = "RAW_OCR_SHOULD_NOT_LEAK";

    @Autowired WebApplicationContext context;
    @Autowired LinkExternalIdentity identities;
    @Autowired ExtractionRequestSizeFilter sizeFilter;
    @Autowired CaptureExtractionOperations captures;
    @Autowired FakeCaptureOcrProvider ocr;
    @Autowired JdbcTemplate jdbc;
    private MockMvc mvc;
    private final List<UUID> testUsers = new ArrayList<>();
    private final Map<UUID, String> subjects = new HashMap<>();

    @BeforeEach
    void prepare() {
        ocr.available(false);
        mvc = MockMvcBuilders.webAppContextSetup(context)
                .addFilters(sizeFilter)
                .apply(springSecurity())
                .build();
    }

    @AfterEach
    void cleanup() {
        ocr.reset();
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
    void historyPagesEachCaptureOnceAcrossJobsAndKeepsHiddenSubmittedReadable() throws Exception {
        UUID owner = linkedOwner("history-owner");
        UUID foreign = linkedOwner("history-foreign");
        UUID main = application(owner, "PREPARING");
        UUID submitted = application(owner, "SUBMITTED");
        UUID trashed = application(owner, "PREPARING");
        UUID foreignApp = application(foreign, "PREPARING");

        UUID hiddenFile = file(owner, "hidden.jpeg", CaptureImageMedia.JPEG);
        UUID twiceFile = file(owner, "twice.png", CaptureImageMedia.PNG);
        UUID tieFile = file(owner, "tie.png", CaptureImageMedia.PNG);
        UUID plainFile = file(owner, "plain.png", CaptureImageMedia.PNG);
        UUID hidden = capture(owner, main, hiddenFile, 25, "2026-03-03T00:00:00Z", true);
        UUID twice = capture(owner, main, twiceFile, 2, "2026-02-02T00:00:00Z", false);
        UUID tie = capture(owner, main, tieFile, 8, "2026-02-02T00:00:00Z", false);
        capture(owner, main, plainFile, 40, "2026-04-04T00:00:00Z", false);
        extraction(owner, hidden, "SUCCEEDED", RAW_OCR, null);
        extraction(owner, twice, "FAILED", null, "PARSE_FAILED");
        extraction(owner, twice, "SUCCEEDED", RAW_OCR, null);
        extraction(owner, tie, "QUEUED", null, null);

        UUID submittedCapture = capture(
                owner, submitted, file(owner, "sent.png", CaptureImageMedia.PNG), 1, "2026-01-01T00:00:00Z", false);
        extraction(owner, submittedCapture, "QUEUED", null, null);
        UUID trashedCapture = capture(
                owner, trashed, file(owner, "gone.png", CaptureImageMedia.PNG), 1, "2026-01-01T00:00:00Z", false);
        extraction(owner, trashedCapture, "FAILED", null, "PARSE_FAILED");
        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", trashed);
        UUID foreignCapture = capture(
                foreign, foreignApp, file(foreign, "other.png", CaptureImageMedia.PNG), 1, "2026-01-01T00:00:00Z", false);
        extraction(foreign, foreignCapture, "QUEUED", null, null);

        List<UUID> expected = jdbc.query("""
                select c.id
                from question_capture c
                where c.owner_id = ? and c.application_id = ?
                  and exists (
                      select 1 from content_extraction e
                      where e.owner_id = c.owner_id and e.application_id = c.application_id
                        and e.capture_id = c.id and e.file_asset_id = c.file_asset_id
                        and e.kind = 'QUESTION_CAPTURE'
                  )
                order by c.created_at desc, c.id asc
                """, (row, index) -> row.getObject(1, UUID.class), owner, main);
        assertThat(expected).containsExactlyInAnyOrder(hidden, twice, tie);
        assertThat(expected.getFirst()).isEqualTo(hidden);

        Stamp mainStamp = stamp(owner, main, hidden);
        Stamp submittedStamp = stamp(owner, submitted, submittedCapture);
        int jobs = count("select count(*) from content_extraction where owner_id=?", owner);

        var page = captures.history(owner, main, 0, 20);
        assertThat(page.page()).isZero();
        assertThat(page.size()).isEqualTo(20);
        assertThat(page.totalElements()).isEqualTo(3);
        assertThat(page.totalPages()).isEqualTo(1);
        assertThat(page.items()).extracting(CaptureHistoryItem::captureId).containsExactlyElementsOf(expected);
        CaptureHistoryItem hiddenItem = page.items().getFirst();
        assertThat(hiddenItem.position()).isEqualTo(25);
        assertThat(hiddenItem.sourceHidden()).isTrue();
        assertThat(hiddenItem.file().id()).isEqualTo(hiddenFile);
        assertThat(hiddenItem.file().originalName()).isEqualTo("hidden.jpeg");
        assertThat(hiddenItem.file().mediaType()).isEqualTo(CaptureImageMedia.JPEG);
        assertThat(hiddenItem.file().size()).isEqualTo(128);
        assertThat(page.items()).filteredOn(item -> item.captureId().equals(twice))
                .singleElement()
                .satisfies(item -> {
                    assertThat(item.sourceHidden()).isFalse();
                    assertThat(item.file().originalName()).isEqualTo("twice.png");
                });

        assertThat(captures.history(owner, main, 0, 1).items()).extracting(CaptureHistoryItem::captureId)
                .containsExactly(expected.get(0));
        assertThat(captures.history(owner, main, 1, 1).items()).extracting(CaptureHistoryItem::captureId)
                .containsExactly(expected.get(1));
        assertThat(captures.history(owner, main, 2, 1).items()).extracting(CaptureHistoryItem::captureId)
                .containsExactly(expected.get(2));
        var past = captures.history(owner, main, 3, 1);
        assertThat(past.items()).isEmpty();
        assertThat(past.totalElements()).isEqualTo(3);
        assertThat(past.totalPages()).isEqualTo(3);

        assertThat(captures.history(owner, submitted, 0, 20).items())
                .extracting(CaptureHistoryItem::captureId).containsExactly(submittedCapture);
        assertThat(captures.history(foreign, foreignApp, 0, 20).totalElements()).isEqualTo(1);
        assertThatThrownBy(() -> captures.history(owner, trashed, 0, 20))
                .isInstanceOf(ExtractionFailure.MissingApplication.class);
        assertThatThrownBy(() -> captures.history(foreign, main, 0, 20))
                .isInstanceOf(ExtractionFailure.MissingApplication.class);
        assertThatThrownBy(() -> captures.history(owner, foreignApp, 0, 20))
                .isInstanceOf(ExtractionFailure.MissingApplication.class);

        String base = "/api/applications/" + main + "/preparation/capture-history";
        mvc.perform(get(base)).andExpect(status().isUnauthorized());
        var body = mvc.perform(get(base).with(authentication(owner)).with(csrf().asHeader()))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(20))
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.totalPages").value(1))
                .andExpect(jsonPath("$.items[0].captureId").value(hidden.toString()))
                .andExpect(jsonPath("$.items[0].position").value(25))
                .andExpect(jsonPath("$.items[0].sourceHidden").value(true))
                .andExpect(jsonPath("$.items[0].file.id").value(hiddenFile.toString()))
                .andExpect(jsonPath("$.items[0].file.originalName").value("hidden.jpeg"))
                .andExpect(jsonPath("$.items[0].file.mediaType").value(CaptureImageMedia.JPEG))
                .andExpect(jsonPath("$.items[0].file.size").value(128))
                .andExpect(jsonPath("$.items[0].status").doesNotExist())
                .andExpect(jsonPath("$.items[0].extractedText").doesNotExist())
                .andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain(RAW_OCR).doesNotContain("job-copy.png");
        assertThat(body.split(twice.toString(), -1)).hasSize(2);

        mvc.perform(get(base).param("page", "1").param("size", "1").with(authentication(owner)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].captureId").value(expected.get(1).toString()))
                .andExpect(jsonPath("$.totalElements").value(3))
                .andExpect(jsonPath("$.totalPages").value(3));
        mvc.perform(get(base).param("page", "0").param("page", "1").with(authentication(owner)))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("INVALID_EXTRACTION"));
        mvc.perform(get(base).param("size", "").with(authentication(owner)))
                .andExpect(status().isBadRequest());
        mvc.perform(get(base).param("captureId", hidden.toString()).with(authentication(owner)))
                .andExpect(status().isBadRequest());
        mvc.perform(get(base).param("size", "101").with(authentication(owner)))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/applications/" + submitted + "/preparation/capture-history")
                        .with(authentication(owner)).with(csrf().asHeader()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].captureId").value(submittedCapture.toString()))
                .andExpect(jsonPath("$.items[0].sourceHidden").value(false));
        mvc.perform(get("/api/applications/" + trashed + "/preparation/capture-history").with(authentication(owner)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));
        mvc.perform(get("/api/applications/" + main + "/preparation/capture-history").with(authentication(foreign)))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("APPLICATION_NOT_FOUND"));

        assertThat(stamp(owner, main, hidden)).isEqualTo(mainStamp);
        assertThat(stamp(owner, submitted, submittedCapture)).isEqualTo(submittedStamp);
        assertThat(count("select count(*) from content_extraction where owner_id=?", owner)).isEqualTo(jobs);
        assertThat(count("select count(*) from question where owner_id=?", owner)).isZero();
        assertThat(ocr.extracts()).isZero();
    }

    private RequestPostProcessor authentication(UUID owner) {
        String subject = subjects.get(owner);
        var token = new OidcIdToken("synthetic-test-token", Instant.now(), Instant.now().plusSeconds(60),
                Map.of("sub", subject, "name", "Test User"));
        var verified = new DefaultOidcUser(List.of(), token);
        var user = new LinkedOidcUser(owner, verified);
        return SecurityMockMvcRequestPostProcessors.authentication(
                new OAuth2AuthenticationToken(user, user.getAuthorities(), "google"));
    }

    private UUID linkedOwner(String prefix) {
        String subject = prefix + "-" + UUID.randomUUID();
        UUID id = identities.link("google", subject);
        testUsers.add(id);
        subjects.put(id, subject);
        return id;
    }

    private UUID application(UUID owner, String status) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into job_application(
                    id, owner_id, request_id, company_name, posting_title, deadline_kind, submission_status)
                values (?, ?, ?, 'Example', 'Backend', 'UNKNOWN', 'PREPARING')
                """, id, owner, UUID.randomUUID());
        if ("SUBMITTED".equals(status)) {
            jdbc.update("""
                    update job_application
                       set submission_status='SUBMITTED', submitted_on=DATE '2026-01-15',
                           submitted_company_name='Example', submitted_posting_title='Backend'
                     where id=?
                    """, id);
        }
        return id;
    }

    private UUID file(UUID owner, String name, String media) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into file_asset(id, owner_id, request_id, original_name, storage_key, status,
                    size_bytes, media_type, sha256, ready_at)
                values (?, ?, ?, ?, ?, 'READY', 128, ?, ?, current_timestamp)
                """, id, owner, UUID.randomUUID(), name, "history-" + id, media, SHA256);
        return id;
    }

    private UUID capture(UUID owner, UUID application, UUID file, int position, String created, boolean hidden) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into question_capture(
                    id, application_id, owner_id, file_asset_id, request_id, position, removed_at, created_at)
                values (?, ?, ?, ?, ?, ?, ?, ?)
                """, id, application, owner, file, UUID.randomUUID(), position,
                hidden ? Timestamp.from(Instant.parse("2026-03-04T00:00:00Z")) : null,
                Timestamp.from(Instant.parse(created)));
        return id;
    }

    private void extraction(UUID owner, UUID capture, String status, String text, String failure) {
        Timestamp finished = "QUEUED".equals(status) ? null : Timestamp.from(Instant.parse("2026-04-01T00:00:00Z"));
        Integer chars = text == null ? null : text.length();
        String completeness = text == null ? null : "UNVERIFIED";
        jdbc.update("""
                insert into content_extraction(
                    id, owner_id, kind, application_id, capture_id, file_asset_id,
                    original_name, media_type, file_size, file_created_at, request_id, creation_fingerprint,
                    status, engine, pipeline_version, extracted_text, char_count, completeness, failure_code,
                    warnings, reviewed, revision, finished_at)
                select ?, ?, 'QUESTION_CAPTURE', c.application_id, c.id, c.file_asset_id,
                       'job-copy.png', f.media_type, f.size_bytes, f.created_at, ?, ?,
                       ?, 'unavailable-engine', 'capture-ocr-v1', ?, ?, ?, ?,
                       '[]', false, 0, ?
                  from question_capture c
                  join file_asset f on f.id = c.file_asset_id and f.owner_id = c.owner_id
                 where c.id = ? and c.owner_id = ?
                """,
                UUID.randomUUID(), owner, UUID.randomUUID(), FINGERPRINT,
                status, text, chars, completeness, failure, finished, capture, owner);
    }

    private Stamp stamp(UUID owner, UUID application, UUID capture) {
        return jdbc.queryForObject("""
                select a.preparation_revision, a.revision, a.submission_status,
                       (select count(*) from question q where q.application_id=a.id),
                       (c.removed_at is not null)
                  from job_application a
                  join question_capture c on c.application_id=a.id and c.id=?
                 where a.id=? and a.owner_id=?
                """, (row, index) -> new Stamp(
                row.getLong(1), row.getLong(2), row.getString(3), row.getInt(4), row.getBoolean(5)
        ), capture, application, owner);
    }

    private int count(String sql, UUID owner) {
        Integer value = jdbc.queryForObject(sql, Integer.class, owner);
        return value == null ? 0 : value;
    }

    private record Stamp(long preparationRevision, long revision, String status, int questions, boolean hidden) {
    }
}
