package com.applytrack.extraction.adapter;

import com.applytrack.documents.application.CreateDocumentInput;
import com.applytrack.documents.application.DocumentOperations;
import com.applytrack.extraction.application.ClaimedJob;
import com.applytrack.extraction.application.CreateExtractionInput;
import com.applytrack.extraction.application.ExtractionOperations;
import com.applytrack.extraction.application.ExtractionStore;
import com.applytrack.extraction.application.ExtractionView;
import com.applytrack.extraction.application.ExtractionWorker;
import com.applytrack.extraction.application.ReviewExtractionInput;
import com.applytrack.files.FileFixtures;
import com.applytrack.files.application.FileOperations;
import com.applytrack.files.application.FileUpload;
import java.io.ByteArrayInputStream;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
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

@SpringBootTest(properties = "applytrack.extraction.polling-enabled=false")
@Import(FakeDocumentTextParserConfiguration.class)
class ExtractionWorkerTests {
    @DynamicPropertySource
    static void storageRoot(DynamicPropertyRegistry registry) {
        registry.add("applytrack.files.root", () -> {
            try {
                return java.nio.file.Files.createTempDirectory("applytrack-extraction-store-").toString();
            } catch (Exception error) {
                throw new IllegalStateException(error);
            }
        });
    }

    @Autowired ExtractionOperations extractions;
    @Autowired ExtractionWorker worker;
    @Autowired ExtractionStore store;
    @Autowired DocumentOperations documents;
    @Autowired FileOperations files;
    @Autowired FakeDocumentTextParser parser;
    @Autowired JdbcTemplate jdbc;

    private final List<UUID> createdOwners = new ArrayList<>();

    @BeforeEach
    void resetParser() {
        parser.reset();
    }

    @AfterEach
    void cleanup() {
        for (UUID owner : createdOwners) {
            jdbc.update("delete from content_extraction where owner_id=?", owner);
            jdbc.update("delete from document_version where owner_id=?", owner);
            jdbc.update("delete from document where owner_id=?", owner);
            jdbc.update("delete from file_asset where owner_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void successfulParseStoresFixedWarningsAndClosesTheSourceStream() {
        var owner = owner();
        var version = uploadedPdf(owner, "resume.pdf");
        var job = extractions.request(owner, version, new CreateExtractionInput(UUID.randomUUID(), null)).view();
        parser.succeed("성공 본문", 2);

        worker.runOnce();

        ExtractionView done = extractions.get(owner, job.id());
        assertThat(done.status()).isEqualTo("SUCCEEDED");
        assertThat(done.charCount()).isEqualTo("성공 본문".length());
        assertThat(done.pageCount()).isEqualTo(2);
        assertThat(done.completeness()).isEqualTo("UNVERIFIED");
        assertThat(done.warnings()).containsExactly("LAYOUT_UNVERIFIED", "OCR_NOT_PERFORMED");
        assertThat(done.failureCode()).isNull();
        assertThat(parser.closed()).isTrue();
        assertThat(extractions.preview(owner, job.id(), 0, 20).items().getFirst().text()).isEqualTo("성공 본문");
    }

    @Test
    void parserFailureKeepsOriginalDocumentAndDoesNotOverwriteASucceededRow() {
        var owner = owner();
        var version = uploadedPdf(owner, "resume.pdf");
        var documentId = jdbc.queryForObject(
                "select document_id from document_version where id=?", UUID.class, version);
        var before = jdbc.queryForObject("select revision from document where id=?", Long.class, documentId);
        var job = extractions.request(owner, version, new CreateExtractionInput(UUID.randomUUID(), null)).view();
        parser.fail("NO_EXTRACTABLE_TEXT");

        worker.runOnce();

        ExtractionView failed = extractions.get(owner, job.id());
        assertThat(failed.status()).isEqualTo("FAILED");
        assertThat(failed.failureCode()).isEqualTo("NO_EXTRACTABLE_TEXT");
        assertThat(failed.charCount()).isNull();
        assertThat(jdbc.queryForObject("select revision from document where id=?", Long.class, documentId)).isEqualTo(before);
        assertThat(parser.closed()).isTrue();

        var second = extractions.request(owner, version, new CreateExtractionInput(UUID.randomUUID(), failed.id())).view();
        parser.succeed("재시도 성공", 1);
        worker.runOnce();
        extractions.review(owner, second.id(), new ReviewExtractionInput(0L, true));
        ClaimedJob late = new ClaimedJob(second.id(), owner, failed.file().id(), failed.file().mediaType(),
                UUID.randomUUID(), 1);
        boolean overwritten = store.completeFailure(late, "INTERNAL_ERROR", OffsetDateTime.now(ZoneOffset.UTC));
        assertThat(overwritten).isFalse();
        assertThat(extractions.get(owner, second.id()).status()).isEqualTo("SUCCEEDED");
        assertThat(extractions.get(owner, second.id()).reviewed()).isTrue();
    }

    @Test
    void missingStoredBytesFailAsFileUnavailableWithoutStoppingLaterJobs() {
        var owner = owner();
        var missing = metadataPdf(owner, "missing.pdf");
        var ready = uploadedPdf(owner, "ready.pdf");
        var first = extractions.request(owner, missing, new CreateExtractionInput(UUID.randomUUID(), null)).view();
        var second = extractions.request(owner, ready, new CreateExtractionInput(UUID.randomUUID(), null)).view();

        worker.runOnce();
        worker.runOnce();

        assertThat(extractions.get(owner, first.id()).failureCode()).isEqualTo("FILE_UNAVAILABLE");
        assertThat(extractions.get(owner, second.id()).status()).isEqualTo("SUCCEEDED");
    }

    @Test
    void expiredLeaseIsReclaimedAndLateCompletionIsIgnored() {
        var owner = owner();
        var version = uploadedPdf(owner, "resume.pdf");
        var job = extractions.request(owner, version, new CreateExtractionInput(UUID.randomUUID(), null)).view();
        ClaimedJob first = store.claimNext(OffsetDateTime.now(ZoneOffset.UTC)).orElseThrow();
        jdbc.update("update content_extraction set lease_until = current_timestamp - interval '1 second' where id=?",
                job.id());

        parser.succeed("재할당 본문", 1);
        worker.runOnce();

        ExtractionView done = extractions.get(owner, job.id());
        assertThat(done.status()).isEqualTo("SUCCEEDED");
        boolean late = store.completeSuccess(
                first, "늦은 본문", 4, 1, List.of("LAYOUT_UNVERIFIED", "OCR_NOT_PERFORMED"),
                OffsetDateTime.now(ZoneOffset.UTC));
        assertThat(late).isFalse();
        assertThat(jdbc.queryForObject("select extracted_text from content_extraction where id=?", String.class, job.id()))
                .isEqualTo("재할당 본문");
        assertThat(jdbc.queryForObject("select claim_generation from content_extraction where id=?", Long.class, job.id()))
                .isEqualTo(2);
    }

    @Test
    void thirdExpiredClaimBecomesWorkerInterrupted() {
        var owner = owner();
        var version = uploadedPdf(owner, "resume.pdf");
        var job = extractions.request(owner, version, new CreateExtractionInput(UUID.randomUUID(), null)).view();
        jdbc.update("""
                update content_extraction
                   set status='RUNNING', claim_token=?, claim_generation=3, attempt_count=3,
                       lease_until=current_timestamp - interval '1 second', started_at=current_timestamp
                 where id=?
                """, UUID.randomUUID(), job.id());

        worker.runOnce();

        ExtractionView failed = extractions.get(owner, job.id());
        assertThat(failed.status()).isEqualTo("FAILED");
        assertThat(failed.failureCode()).isEqualTo("WORKER_INTERRUPTED");
        assertThat(parser.extracts()).isZero();
    }

    @Test
    void unexpectedParserCrashStoresInternalErrorAndDocxSuccessOmitsPageCount() {
        var owner = owner();
        var pdf = uploadedPdf(owner, "crash.pdf");
        var crash = extractions.request(owner, pdf, new CreateExtractionInput(UUID.randomUUID(), null)).view();
        parser.crash(new IllegalStateException("parser exploded"));
        worker.runOnce();
        assertThat(extractions.get(owner, crash.id()).failureCode()).isEqualTo("INTERNAL_ERROR");

        parser.reset();
        var docx = uploadedDocx(owner, "letter.docx");
        var job = extractions.request(owner, docx, new CreateExtractionInput(UUID.randomUUID(), null)).view();
        parser.succeed("문서 본문", 9);
        worker.runOnce();
        ExtractionView done = extractions.get(owner, job.id());
        assertThat(done.status()).isEqualTo("SUCCEEDED");
        assertThat(done.engine()).isEqualTo("poi-6.0.1");
        assertThat(done.pageCount()).isNull();
        assertThat(done.warnings()).hasSize(2);
    }

    private UUID uploadedPdf(UUID owner, String name) {
        var uploaded = files.upload(owner, new FileUpload(
                UUID.randomUUID(), name, new ByteArrayInputStream(FileFixtures.pdf(name))));
        return documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "RESUME", name, uploaded.id()))
                .latestVersion().id();
    }

    private UUID uploadedDocx(UUID owner, String name) {
        try {
            var uploaded = files.upload(owner, new FileUpload(
                    UUID.randomUUID(), name, new ByteArrayInputStream(FileFixtures.docx())));
            return documents.create(owner, new CreateDocumentInput(
                    UUID.randomUUID(), "COVER_LETTER", name, uploaded.id())).latestVersion().id();
        } catch (Exception error) {
            throw new IllegalStateException(error);
        }
    }

    private UUID metadataPdf(UUID owner, String name) {
        UUID file = UUID.randomUUID();
        jdbc.update("""
                insert into file_asset(id, owner_id, request_id, original_name, storage_key, status,
                    size_bytes, media_type, sha256, ready_at)
                values (?, ?, ?, ?, ?, 'READY', 128, 'application/pdf', ?, current_timestamp)
                """, file, owner, UUID.randomUUID(), name, UUID.randomUUID().toString(),
                "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa");
        return documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "RESUME", name, file))
                .latestVersion().id();
    }

    private UUID owner() {
        UUID id = UUID.randomUUID();
        jdbc.update("insert into app_user(id) values(?)", id);
        createdOwners.add(id);
        return id;
    }
}
