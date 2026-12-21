package com.applytrack.extraction.adapter;

import com.applytrack.documents.application.CreateDocumentInput;
import com.applytrack.documents.application.DocumentOperations;
import com.applytrack.extraction.application.CaptureExtractionOperations;
import com.applytrack.extraction.application.ClaimedJob;
import com.applytrack.extraction.application.CreateExtractionInput;
import com.applytrack.extraction.application.ExtractionOperations;
import com.applytrack.extraction.application.ExtractionStore;
import com.applytrack.extraction.application.ExtractionWorker;
import com.applytrack.files.FileFixtures;
import com.applytrack.files.application.FileOperations;
import com.applytrack.files.application.FileUpload;
import com.applytrack.preparation.application.CaptureInput;
import com.applytrack.preparation.application.PreparationOperations;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = "applytrack.extraction.polling-enabled=false")
@Import({FakeDocumentTextParserConfiguration.class, FakeCaptureOcrProviderConfiguration.class})
class CaptureExtractionWorkerTests {
    @DynamicPropertySource
    static void storageRoot(DynamicPropertyRegistry registry) {
        registry.add("applytrack.files.root", () -> {
            try {
                return java.nio.file.Files.createTempDirectory("applytrack-capture-ocr-store-").toString();
            } catch (Exception error) {
                throw new IllegalStateException(error);
            }
        });
    }

    @Autowired CaptureExtractionOperations captures;
    @Autowired ExtractionOperations documents;
    @Autowired ExtractionWorker worker;
    @Autowired ExtractionStore store;
    @Autowired PreparationOperations preparations;
    @Autowired DocumentOperations library;
    @Autowired FileOperations files;
    @Autowired FakeCaptureOcrProvider ocr;
    @Autowired FakeDocumentTextParser parser;
    @Autowired JdbcTemplate jdbc;

    private final List<UUID> createdOwners = new ArrayList<>();

    @BeforeEach
    void resetFakes() {
        ocr.reset();
        parser.reset();
    }

    @AfterEach
    void cleanup() {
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
    void captureSuccessStoresRawSnapshotWithoutChangingQuestionsAndDocumentJobsStillParse() {
        var owner = owner();
        var application = preparingApplication(owner);
        var capture = uploadedCapture(owner, application, "문항.png");
        var job = captures.request(owner, application, capture, new CreateExtractionInput(UUID.randomUUID(), null)).view();
        ocr.succeed("원문 블록");

        worker.runOnce();

        var done = captures.get(owner, application, job.id());
        assertThat(done.status()).isEqualTo("SUCCEEDED");
        assertThat(done.charCount()).isEqualTo("원문 블록".length());
        assertThat(done.completeness()).isEqualTo("UNVERIFIED");
        assertThat(done.warnings()).containsExactly("OCR_UNVERIFIED", "LAYOUT_UNVERIFIED");
        assertThat(done.revision()).isZero();
        assertThat(ocr.closed()).isTrue();
        assertThat(captures.preview(owner, application, job.id(), 0, 20).items().getFirst().text()).isEqualTo("원문 블록");
        assertThat(jdbc.queryForObject("select count(*) from question where application_id=?", Integer.class, application))
                .isZero();
        assertThat(jdbc.queryForObject(
                "select preparation_revision from job_application where id=?", Long.class, application)).isEqualTo(1L);

        var version = uploadedPdf(owner, "resume.pdf");
        var documentJob = documents.request(owner, version, new CreateExtractionInput(UUID.randomUUID(), null)).view();
        parser.succeed("문서 본문", 1);
        worker.runOnce();
        assertThat(documents.get(owner, documentJob.id()).status()).isEqualTo("SUCCEEDED");
        assertThat(documents.get(owner, documentJob.id()).warnings())
                .containsExactly("LAYOUT_UNVERIFIED", "OCR_NOT_PERFORMED");
    }

    @Test
    void trashedParentFailsNewClaimWithoutOcrAndLateSuccessAfterTrashIsKept() {
        var owner = owner();
        var application = preparingApplication(owner);
        var capture = uploadedCapture(owner, application, "trash.png");
        var queued = captures.request(owner, application, capture, new CreateExtractionInput(UUID.randomUUID(), null)).view();
        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", application);

        worker.runOnce();

        assertThat(jdbc.queryForObject("select status from content_extraction where id=?", String.class, queued.id()))
                .isEqualTo("FAILED");
        assertThat(jdbc.queryForObject("select failure_code from content_extraction where id=?", String.class, queued.id()))
                .isEqualTo("SOURCE_UNAVAILABLE");
        assertThat(ocr.extracts()).isZero();

        jdbc.update("update job_application set trashed_at=null where id=?", application);
        var running = captures.request(owner, application, capture, new CreateExtractionInput(UUID.randomUUID(), queued.id())).view();
        ClaimedJob claimed = store.claimNext(OffsetDateTime.now(ZoneOffset.UTC)).orElseThrow();
        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", application);
        ocr.succeed("늦은 원문");
        boolean stored = store.completeSuccess(
                claimed, "늦은 원문", "늦은 원문".length(), null,
                List.of("OCR_UNVERIFIED", "LAYOUT_UNVERIFIED"),
                OffsetDateTime.now(ZoneOffset.UTC));
        assertThat(stored).isTrue();
        assertThat(jdbc.queryForObject("select extracted_text from content_extraction where id=?", String.class, running.id()))
                .isEqualTo("늦은 원문");
    }

    @Test
    void expiredLeaseIsReclaimedAndOversizedCaptureFailsLimit() {
        var owner = owner();
        var application = preparingApplication(owner);
        var capture = uploadedCapture(owner, application, "lease.png");
        var job = captures.request(owner, application, capture, new CreateExtractionInput(UUID.randomUUID(), null)).view();
        ClaimedJob first = store.claimNext(OffsetDateTime.now(ZoneOffset.UTC)).orElseThrow();
        jdbc.update("update content_extraction set lease_until = current_timestamp - interval '1 second' where id=?",
                job.id());
        ocr.succeed("재할당 원문");
        worker.runOnce();
        assertThat(captures.get(owner, application, job.id()).status()).isEqualTo("SUCCEEDED");
        boolean late = store.completeSuccess(
                first, "늦은 본문", 4, null, List.of("OCR_UNVERIFIED", "LAYOUT_UNVERIFIED"),
                OffsetDateTime.now(ZoneOffset.UTC));
        assertThat(late).isFalse();
        assertThat(jdbc.queryForObject("select extracted_text from content_extraction where id=?", String.class, job.id()))
                .isEqualTo("재할당 원문");

        var wideApp = preparingApplication(owner);
        var wide = uploadedWideCapture(owner, wideApp);
        assertThatThrownBy(() -> captures.request(owner, wideApp, wide, new CreateExtractionInput(UUID.randomUUID(), null)))
                .isInstanceOf(com.applytrack.extraction.application.ExtractionFailure.LimitExceeded.class);
    }

    private UUID uploadedCapture(UUID owner, UUID application, String name) {
        try {
            var uploaded = files.upload(owner, new FileUpload(
                    UUID.randomUUID(), name, new ByteArrayInputStream(FileFixtures.png())));
            return preparations.addCapture(owner, application, new CaptureInput(
                    UUID.randomUUID(), uploaded.id(), currentRevision(application))).captureId();
        } catch (Exception error) {
            throw new IllegalStateException(error);
        }
    }

    private UUID uploadedWideCapture(UUID owner, UUID application) {
        try {
            BufferedImage image = new BufferedImage(6001, 2, BufferedImage.TYPE_INT_RGB);
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(image, "png", out);
            image.flush();
            var uploaded = files.upload(owner, new FileUpload(
                    UUID.randomUUID(), "wide.png", new ByteArrayInputStream(out.toByteArray())));
            return preparations.addCapture(owner, application, new CaptureInput(
                    UUID.randomUUID(), uploaded.id(), 0L)).captureId();
        } catch (Exception error) {
            throw new IllegalStateException(error);
        }
    }

    private UUID uploadedPdf(UUID owner, String name) {
        var uploaded = files.upload(owner, new FileUpload(
                UUID.randomUUID(), name, new ByteArrayInputStream(FileFixtures.pdf(name))));
        return library.create(owner, new CreateDocumentInput(UUID.randomUUID(), "RESUME", name, uploaded.id()))
                .latestVersion().id();
    }

    private long currentRevision(UUID application) {
        Long revision = jdbc.queryForObject(
                "select preparation_revision from job_application where id=?", Long.class, application);
        return revision == null ? 0 : revision;
    }

    private UUID owner() {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into app_user(id) values(?)", id);
        createdOwners.add(id);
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
}
