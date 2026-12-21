package com.applytrack.extraction.adapter;

import com.applytrack.documents.application.CreateDocumentInput;
import com.applytrack.documents.application.DocumentOperations;
import com.applytrack.documents.domain.AcceptedDocumentMedia;
import com.applytrack.extraction.application.CaptureExtractionOperations;
import com.applytrack.extraction.application.CaptureExtractionView;
import com.applytrack.extraction.application.CreateExtractionInput;
import com.applytrack.extraction.application.ExtractionFailure;
import com.applytrack.extraction.application.ExtractionOperations;
import com.applytrack.extraction.domain.CaptureOcrLimits;
import com.applytrack.preparation.application.CaptureInput;
import com.applytrack.preparation.application.PreparationOperations;
import com.applytrack.preparation.domain.CaptureImageMedia;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = "applytrack.extraction.polling-enabled=false")
@Import({FakeDocumentTextParserConfiguration.class, FakeCaptureOcrProviderConfiguration.class})
class CaptureExtractionPersistenceTests {
    private static final String SHA256 = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

    @Autowired CaptureExtractionOperations captures;
    @Autowired ExtractionOperations documents;
    @Autowired PreparationOperations preparations;
    @Autowired DocumentOperations library;
    @Autowired FakeCaptureOcrProvider ocr;
    @Autowired JdbcTemplate jdbc;

    private final List<UUID> createdOwners = new ArrayList<>();

    @AfterEach
    void cleanup() {
        ocr.reset();
        for (UUID owner : createdOwners) {
            jdbc.update("delete from content_extraction where owner_id=?", owner);
            jdbc.update("delete from question_capture where owner_id=?", owner);
            jdbc.update("delete from question where owner_id=?", owner);
            jdbc.update("delete from document_version where owner_id=?", owner);
            jdbc.update("delete from document where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from file_asset where owner_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void requestFixesExactCaptureFileAndKeepsDocumentXor() {
        var owner = owner();
        var other = owner();
        var application = preparingApplication(owner);
        var capture = capture(owner, application, "문항.png");
        var created = captures.request(owner, application, capture, new CreateExtractionInput(UUID.randomUUID(), null));
        CaptureExtractionView view = created.view();

        assertThat(created.created()).isTrue();
        assertThat(view.kind()).isEqualTo("QUESTION_CAPTURE");
        assertThat(view.applicationId()).isEqualTo(application);
        assertThat(view.captureId()).isEqualTo(capture);
        assertThat(view.pipelineVersion()).isEqualTo("capture-ocr-v1");
        assertThat(view.engine()).isEqualTo(CaptureOcrLimits.ENGINE);
        assertThat(view.status()).isEqualTo("QUEUED");
        assertThat(view.sourceHidden()).isFalse();
        assertThat(view.charCount()).isNull();
        assertThat(jdbc.queryForObject(
                "select document_id is null and document_version_id is null and version_no is null from content_extraction where id=?",
                Boolean.class, view.id())).isTrue();

        assertThatThrownBy(() -> captures.request(other, application, capture, new CreateExtractionInput(UUID.randomUUID(), null)))
                .isInstanceOf(ExtractionFailure.MissingApplication.class);
        assertThatThrownBy(() -> documents.get(owner, view.id()))
                .isInstanceOf(ExtractionFailure.MissingExtraction.class);
        assertThatThrownBy(() -> documents.preview(owner, view.id(), 0, 20))
                .isInstanceOf(ExtractionFailure.MissingExtraction.class);
        assertThatThrownBy(() -> documents.review(owner, view.id(),
                new com.applytrack.extraction.application.ReviewExtractionInput(0L, true)))
                .isInstanceOf(ExtractionFailure.MissingExtraction.class);
    }

    @Test
    void parentGateReplayHiddenSubmittedTrashAndRetryFollowCaptureContract() {
        var owner = owner();
        var application = preparingApplication(owner);
        var capture = capture(owner, application, "a.png");
        UUID requestId = UUID.randomUUID();
        var created = captures.request(owner, application, capture, new CreateExtractionInput(requestId, null)).view();

        preparations.hideCapture(owner, application, capture, 1L);
        var replayHidden = captures.request(owner, application, capture, new CreateExtractionInput(requestId, null));
        assertThat(replayHidden.created()).isFalse();
        assertThat(replayHidden.view().id()).isEqualTo(created.id());
        assertThat(replayHidden.view().sourceHidden()).isTrue();
        assertThat(captures.get(owner, application, created.id()).sourceHidden()).isTrue();
        assertThatThrownBy(() -> captures.request(owner, application, capture, new CreateExtractionInput(UUID.randomUUID(), null)))
                .isInstanceOf(ExtractionFailure.MissingCapture.class);

        var secondApp = preparingApplication(owner);
        var secondCapture = capture(owner, secondApp, "b.png");
        var submittedJob = captures.request(owner, secondApp, secondCapture, new CreateExtractionInput(UUID.randomUUID(), null)).view();
        markSubmitted(secondApp);
        assertThat(captures.get(owner, secondApp, submittedJob.id()).id()).isEqualTo(submittedJob.id());
        assertThatThrownBy(() -> captures.request(owner, secondApp, secondCapture, new CreateExtractionInput(UUID.randomUUID(), null)))
                .isInstanceOf(ExtractionFailure.Closed.class);

        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", application);
        assertThatThrownBy(() -> captures.request(owner, application, capture, new CreateExtractionInput(requestId, null)))
                .isInstanceOf(ExtractionFailure.MissingApplication.class);
        assertThatThrownBy(() -> captures.get(owner, application, created.id()))
                .isInstanceOf(ExtractionFailure.MissingApplication.class);

        var retryApp = preparingApplication(owner);
        var retryCapture = capture(owner, retryApp, "c.png");
        var failed = captures.request(owner, retryApp, retryCapture, new CreateExtractionInput(UUID.randomUUID(), null)).view();
        jdbc.update("""
                update content_extraction
                   set status='FAILED', failure_code='PARSE_FAILED', finished_at=current_timestamp
                 where id=?
                """, failed.id());
        var retry = captures.request(owner, retryApp, retryCapture, new CreateExtractionInput(UUID.randomUUID(), failed.id()));
        assertThat(retry.created()).isTrue();
        assertThat(retry.view().retryOf()).isEqualTo(failed.id());
        assertThatThrownBy(() -> captures.request(owner, retryApp, retryCapture, new CreateExtractionInput(UUID.randomUUID(), null)))
                .isInstanceOf(ExtractionFailure.InProgress.class);
    }

    @Test
    void ownerQuotaCountsDocumentAndCaptureJobsTogether() {
        var owner = owner();
        var application = preparingApplication(owner);
        var first = capture(owner, application, "one.png");
        var secondFile = readyFile(owner, "two.png", CaptureImageMedia.PNG);
        var second = preparations.addCapture(owner, application, new CaptureInput(UUID.randomUUID(), secondFile, 1L)).captureId();
        var version = documentVersion(owner, "resume.pdf");
        documents.request(owner, version, new CreateExtractionInput(UUID.randomUUID(), null));
        captures.request(owner, application, first, new CreateExtractionInput(UUID.randomUUID(), null));
        captures.request(owner, application, second, new CreateExtractionInput(UUID.randomUUID(), null));
        var thirdFile = readyFile(owner, "three.png", CaptureImageMedia.PNG);
        var third = preparations.addCapture(owner, application, new CaptureInput(UUID.randomUUID(), thirdFile, 2L)).captureId();
        assertThatThrownBy(() -> captures.request(owner, application, third, new CreateExtractionInput(UUID.randomUUID(), null)))
                .isInstanceOf(ExtractionFailure.RateLimited.class);
    }

    @Test
    void unavailableProviderRejectsNewRowsAfterReplayAndDatabaseRejectsBrokenXor() {
        var owner = owner();
        var application = preparingApplication(owner);
        var capture = capture(owner, application, "ready.png");
        UUID requestId = UUID.randomUUID();
        var created = captures.request(owner, application, capture, new CreateExtractionInput(requestId, null)).view();
        ocr.available(false);
        var replay = captures.request(owner, application, capture, new CreateExtractionInput(requestId, null));
        assertThat(replay.created()).isFalse();
        assertThat(replay.view().id()).isEqualTo(created.id());
        var otherCaptureFile = readyFile(owner, "other.png", CaptureImageMedia.PNG);
        var otherCapture = preparations.addCapture(owner, application, new CaptureInput(UUID.randomUUID(), otherCaptureFile, 1L)).captureId();
        assertThatThrownBy(() -> captures.request(owner, application, otherCapture, new CreateExtractionInput(UUID.randomUUID(), null)))
                .isInstanceOf(ExtractionFailure.Unavailable.class);

        assertThatThrownBy(() -> jdbc.update("""
                insert into content_extraction(
                    id, owner_id, kind, application_id, capture_id, document_id, document_version_id, file_asset_id,
                    version_no, original_name, media_type, file_size, file_created_at, request_id, creation_fingerprint,
                    status, engine, pipeline_version)
                values (?, ?, 'QUESTION_CAPTURE', ?, ?, ?, ?, ?, 1, 'x.png', 'image/png', 128, current_timestamp, ?, ?,
                        'QUEUED', ?, 'capture-ocr-v1')
                """,
                UUID.randomUUID(), owner, application, capture, UUID.randomUUID(), UUID.randomUUID(),
                jdbc.queryForObject("select file_asset_id from question_capture where id=?", UUID.class, capture),
                UUID.randomUUID(), SHA256, CaptureOcrLimits.ENGINE
        )).isInstanceOf(DataIntegrityViolationException.class);

        var version = documentVersion(owner, "keep.pdf");
        var documentJob = documents.request(owner, version, new CreateExtractionInput(UUID.randomUUID(), null)).view();
        assertThat(documentJob.kind()).isEqualTo("DOCUMENT_TEXT");
        assertThat(documentJob.versionNo()).isEqualTo(1);
        assertThatThrownBy(() -> captures.get(owner, application, documentJob.id()))
                .isInstanceOf(ExtractionFailure.MissingExtraction.class);
    }

    @Test
    void concurrentDocumentAndCaptureReservationsShareOneOwnerQuota() throws Exception {
        UUID owner = owner();
        documents.request(owner, documentVersion(owner, "existing.pdf"), new CreateExtractionInput(UUID.randomUUID(), null));
        UUID versionOne = documentVersion(owner, "one.pdf");
        UUID versionTwo = documentVersion(owner, "two.pdf");
        UUID appOne = preparingApplication(owner);
        UUID appTwo = preparingApplication(owner);
        UUID captureOne = capture(owner, appOne, "one.png");
        UUID captureTwo = capture(owner, appTwo, "two.png");
        var gate = new java.util.concurrent.CyclicBarrier(4);
        List<Runnable> commands = List.of(
                () -> documents.request(owner, versionOne, new CreateExtractionInput(UUID.randomUUID(), null)),
                () -> documents.request(owner, versionTwo, new CreateExtractionInput(UUID.randomUUID(), null)),
                () -> captures.request(owner, appOne, captureOne, new CreateExtractionInput(UUID.randomUUID(), null)),
                () -> captures.request(owner, appTwo, captureTwo, new CreateExtractionInput(UUID.randomUUID(), null)));
        try (var pool = java.util.concurrent.Executors.newFixedThreadPool(4)) {
            var futures = commands.stream().map(command -> pool.submit(() -> {
                gate.await(10, java.util.concurrent.TimeUnit.SECONDS);
                try {
                    command.run();
                    return "CREATED";
                } catch (ExtractionFailure.RateLimited expected) {
                    return "LIMITED";
                }
            })).toList();
            List<String> outcomes = new ArrayList<>();
            for (var future : futures) outcomes.add(future.get(20, java.util.concurrent.TimeUnit.SECONDS));
            assertThat(outcomes).containsExactlyInAnyOrder("CREATED", "CREATED", "LIMITED", "LIMITED");
        }
        assertThat(jdbc.queryForObject("select count(*) from content_extraction where owner_id=? and status='QUEUED'",
                Integer.class, owner)).isEqualTo(3);
    }

    private UUID capture(UUID owner, UUID application, String name) {
        UUID file = readyFile(owner, name, CaptureImageMedia.PNG);
        return preparations.addCapture(owner, application, new CaptureInput(UUID.randomUUID(), file, currentRevision(application)))
                .captureId();
    }

    private long currentRevision(UUID application) {
        Long revision = jdbc.queryForObject(
                "select preparation_revision from job_application where id=?", Long.class, application);
        return revision == null ? 0 : revision;
    }

    private UUID documentVersion(UUID owner, String name) {
        var file = readyFile(owner, name, AcceptedDocumentMedia.PDF);
        return library.create(owner, new CreateDocumentInput(UUID.randomUUID(), "RESUME", name, file))
                .latestVersion().id();
    }

    private UUID owner() {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into app_user(id) values(?)", id);
        createdOwners.add(id);
        return id;
    }

    private UUID readyFile(UUID owner, String name, String mediaType) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into file_asset(id, owner_id, request_id, original_name, storage_key, status,
                    size_bytes, media_type, sha256, ready_at)
                values (?, ?, ?, ?, ?, 'READY', 128, ?, ?, current_timestamp)
                """, id, owner, UUID.randomUUID(), name, "store-" + id, mediaType, SHA256);
        return id;
    }

    private UUID preparingApplication(UUID owner) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into job_application(id, owner_id, request_id, company_name, posting_title, deadline_kind, submission_status)
                values (?, ?, ?, 'Example', 'Backend', 'UNKNOWN', 'PREPARING')
                """, id, owner, UUID.randomUUID());
        return id;
    }

    private void markSubmitted(UUID application) {
        jdbc.update("""
                update job_application
                set submission_status='SUBMITTED', submitted_on=current_date,
                    submitted_company_name='Example', submitted_posting_title='Backend', revision=revision+1
                where id=?
                """, application);
    }
}
