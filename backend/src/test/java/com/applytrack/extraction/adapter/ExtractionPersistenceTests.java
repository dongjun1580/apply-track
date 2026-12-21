package com.applytrack.extraction.adapter;

import com.applytrack.documents.application.CreateDocumentInput;
import com.applytrack.documents.application.DocumentOperations;
import com.applytrack.documents.domain.AcceptedDocumentMedia;
import com.applytrack.extraction.application.CreateExtractionInput;
import com.applytrack.extraction.application.ExtractionFailure;
import com.applytrack.extraction.application.ExtractionOperations;
import com.applytrack.extraction.application.ExtractionView;
import com.applytrack.extraction.application.ReviewExtractionInput;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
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
@Import(FakeDocumentTextParserConfiguration.class)
class ExtractionPersistenceTests {
    private static final String SHA256 = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";

    @Autowired ExtractionOperations extractions;
    @Autowired DocumentOperations documents;
    @Autowired JdbcTemplate jdbc;

    private final List<UUID> createdOwners = new ArrayList<>();

    @AfterEach
    void cleanup() {
        for (UUID owner : createdOwners) {
            jdbc.update("delete from content_extraction where owner_id=?", owner);
            jdbc.update("delete from submitted_document where owner_id=?", owner);
            jdbc.update("delete from document_version where owner_id=?", owner);
            jdbc.update("delete from document where owner_id=?", owner);
            jdbc.update("delete from file_asset where owner_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
    }

    @Test
    void requestSnapshotsExactOwnedVersionIncludingHiddenAndKeepsParentStamps() {
        var owner = owner();
        var other = owner();
        var file = readyFile(owner, "resume.pdf", AcceptedDocumentMedia.PDF);
        var document = documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "RESUME", "이력서", file));
        UUID versionId = document.latestVersion().id();
        documents.hide(owner, document.id());
        var before = parentStamp(document.id(), file);

        var created = extractions.request(owner, versionId, new CreateExtractionInput(UUID.randomUUID(), null));
        ExtractionView view = created.view();
        assertThat(created.created()).isTrue();
        assertThat(view.documentVersionId()).isEqualTo(versionId);
        assertThat(view.documentId()).isEqualTo(document.id());
        assertThat(view.versionNo()).isEqualTo(1);
        assertThat(view.file().id()).isEqualTo(file);
        assertThat(view.file().originalName()).isEqualTo("resume.pdf");
        assertThat(view.status()).isEqualTo("QUEUED");
        assertThat(view.engine()).isEqualTo("pdfbox-3.0.8");
        assertThat(view.pipelineVersion()).isEqualTo("doc-text-v1");
        assertThat(view.charCount()).isNull();
        assertThat(view.pageCount()).isNull();
        assertThat(view.completeness()).isNull();
        assertThat(view.warnings()).isEmpty();
        assertThat(view.failureCode()).isNull();
        assertThat(view.reviewed()).isFalse();
        assertThat(view.revision()).isZero();
        assertThat(parentStamp(document.id(), file)).isEqualTo(before);

        assertThatThrownBy(() -> extractions.request(other, versionId, new CreateExtractionInput(UUID.randomUUID(), null)))
                .isInstanceOf(ExtractionFailure.MissingVersion.class);
        assertThatThrownBy(() -> extractions.get(other, view.id()))
                .isInstanceOf(ExtractionFailure.MissingExtraction.class);
        assertThat(extractions.list(owner, versionId, 0, 20).items()).extracting(ExtractionView::id)
                .containsExactly(view.id());
    }

    @Test
    void replayReturnsCurrentJobAndRejectsDifferentSourceOrRetryFingerprint() {
        var owner = owner();
        var first = version(owner, "a.pdf");
        var second = version(owner, "b.pdf");
        UUID requestId = UUID.randomUUID();
        var created = extractions.request(owner, first, new CreateExtractionInput(requestId, null)).view();
        jdbc.update("update content_extraction set status='FAILED', failure_code='PARSE_FAILED', finished_at=current_timestamp where id=?",
                created.id());

        var replay = extractions.request(owner, first, new CreateExtractionInput(requestId, null));
        assertThat(replay.created()).isFalse();
        assertThat(replay.view().id()).isEqualTo(created.id());
        assertThat(replay.view().status()).isEqualTo("FAILED");

        assertThatThrownBy(() -> extractions.request(owner, second, new CreateExtractionInput(requestId, null)))
                .isInstanceOf(ExtractionFailure.RequestConflict.class);
        assertThatThrownBy(() -> extractions.request(owner, first, new CreateExtractionInput(requestId, created.id())))
                .isInstanceOf(ExtractionFailure.RequestConflict.class);
    }

    @Test
    void retryRequiresFailedSameSourceAndActiveDuplicateOrQuotaAreRejected() {
        var owner = owner();
        var version = version(owner, "resume.pdf");
        var otherVersion = version(owner, "other.pdf");
        var failed = extractions.request(owner, version, new CreateExtractionInput(UUID.randomUUID(), null)).view();
        jdbc.update("""
                update content_extraction
                   set status='FAILED', failure_code='PARSE_FAILED', finished_at=current_timestamp
                 where id=?
                """, failed.id());

        assertThatThrownBy(() -> extractions.request(owner, otherVersion,
                new CreateExtractionInput(UUID.randomUUID(), failed.id())))
                .isInstanceOf(ExtractionFailure.MissingExtraction.class);
        var succeeded = extractions.request(owner, otherVersion, new CreateExtractionInput(UUID.randomUUID(), null)).view();
        markSucceeded(succeeded.id(), "본문", 1);
        assertThatThrownBy(() -> extractions.request(owner, otherVersion,
                new CreateExtractionInput(UUID.randomUUID(), succeeded.id())))
                .isInstanceOf(ExtractionFailure.InvalidRetry.class);

        var retry = extractions.request(owner, version, new CreateExtractionInput(UUID.randomUUID(), failed.id()));
        assertThat(retry.created()).isTrue();
        assertThat(retry.view().retryOf()).isEqualTo(failed.id());
        assertThatThrownBy(() -> extractions.request(owner, version, new CreateExtractionInput(UUID.randomUUID(), null)))
                .isInstanceOf(ExtractionFailure.InProgress.class);

        var thirdVersion = version(owner, "c.pdf");
        var fourthVersion = version(owner, "d.pdf");
        extractions.request(owner, thirdVersion, new CreateExtractionInput(UUID.randomUUID(), null));
        extractions.request(owner, fourthVersion, new CreateExtractionInput(UUID.randomUUID(), null));
        var fifth = version(owner, "e.pdf");
        assertThatThrownBy(() -> extractions.request(owner, fifth, new CreateExtractionInput(UUID.randomUUID(), null)))
                .isInstanceOf(ExtractionFailure.RateLimited.class);
    }

    @Test
    void concurrentRequestsKeepOneActiveJobAndIndependentReplay() throws Exception {
        var owner = owner();
        var version = version(owner, "resume.pdf");
        UUID shared = UUID.randomUUID();
        var sameKey = runConcurrently(
                () -> extractions.request(owner, version, new CreateExtractionInput(shared, null)),
                () -> extractions.request(owner, version, new CreateExtractionInput(shared, null))
        );
        assertThat(sameKey.errors()).isEmpty();
        assertThat(sameKey.values()).extracting(result -> result.view().id()).containsOnly(sameKey.values().getFirst().view().id());

        jdbc.update("""
                update content_extraction
                   set status='FAILED', failure_code='PARSE_FAILED', finished_at=current_timestamp,
                       claim_token=null, lease_until=null
                 where owner_id=?
                """, owner);

        var different = runConcurrently(
                () -> extractions.request(owner, version, new CreateExtractionInput(UUID.randomUUID(), null)),
                () -> extractions.request(owner, version, new CreateExtractionInput(UUID.randomUUID(), null))
        );
        assertThat(different.values()).hasSize(1);
        assertThat(different.errors()).hasSize(1);
        assertThat(different.errors().getFirst()).isInstanceOf(ExtractionFailure.InProgress.class);
    }

    @Test
    void reviewIncrementsOnlyOnFirstSuccessAndRejectsOverflowWithoutChangingText() {
        var owner = owner();
        var version = version(owner, "resume.pdf");
        var job = extractions.request(owner, version, new CreateExtractionInput(UUID.randomUUID(), null)).view();
        assertThatThrownBy(() -> extractions.review(owner, job.id(), new ReviewExtractionInput(0L, true)))
                .isInstanceOf(ExtractionFailure.NotSucceeded.class);

        markSucceeded(job.id(), "고정 본문", 1);
        var reviewed = extractions.review(owner, job.id(), new ReviewExtractionInput(0L, true));
        assertThat(reviewed.reviewed()).isTrue();
        assertThat(reviewed.revision()).isEqualTo(1);
        assertThat(reviewed.reviewedAt()).isNotNull();
        var replay = extractions.review(owner, job.id(), new ReviewExtractionInput(0L, true));
        assertThat(replay.revision()).isEqualTo(1);
        assertThat(replay.reviewedAt()).isEqualTo(reviewed.reviewedAt());
        assertThat(jdbc.queryForObject("select extracted_text from content_extraction where id=?", String.class, job.id()))
                .isEqualTo("고정 본문");

        var overflow = extractions.request(owner, version(owner, "overflow.pdf"),
                new CreateExtractionInput(UUID.randomUUID(), null)).view();
        markSucceeded(overflow.id(), "다른 본문", 1);
        jdbc.update("update content_extraction set revision=? where id=?", Long.MAX_VALUE, overflow.id());
        assertThatThrownBy(() -> extractions.review(owner, overflow.id(), new ReviewExtractionInput(Long.MAX_VALUE, true)))
                .isInstanceOf(ExtractionFailure.RevisionConflict.class);
        assertThat(jdbc.queryForObject("select extracted_text from content_extraction where id=?", String.class, overflow.id()))
                .isEqualTo("다른 본문");
        assertThat(jdbc.queryForObject("select reviewed from content_extraction where id=?", Boolean.class, overflow.id()))
                .isFalse();
    }

    @Test
    void databaseRejectsBrokenExtractionRows() {
        var owner = owner();
        var version = version(owner, "resume.pdf");
        var job = extractions.request(owner, version, new CreateExtractionInput(UUID.randomUUID(), null)).view();
        assertThatThrownBy(() -> jdbc.update("update content_extraction set status='SUCCEEDED' where id=?", job.id()))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update("update content_extraction set failure_code='PARSE_FAILED' where id=?", job.id()))
                .isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.update(
                "update content_extraction set reviewed=true, reviewed_at=current_timestamp where id=?", job.id()))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    private void markSucceeded(UUID id, String text, int pages) {
        jdbc.update("""
                update content_extraction
                   set status='SUCCEEDED', extracted_text=?, char_count=?, page_count=?, completeness='UNVERIFIED',
                       warnings='["LAYOUT_UNVERIFIED","OCR_NOT_PERFORMED"]', finished_at=current_timestamp,
                       started_at=coalesce(started_at, current_timestamp), claim_token=null, lease_until=null
                 where id=?
                """, text, text.length(), pages, id);
    }

    private UUID version(UUID owner, String name) {
        var file = readyFile(owner, name, AcceptedDocumentMedia.PDF);
        return documents.create(owner, new CreateDocumentInput(UUID.randomUUID(), "RESUME", name, file))
                .latestVersion().id();
    }

    private String parentStamp(UUID documentId, UUID fileId) {
        return jdbc.queryForObject("select revision || ':' || updated_at from document where id=?", String.class, documentId)
                + "|" + jdbc.queryForObject("select sha256 from file_asset where id=?", String.class, fileId);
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

    private <T> ConcurrentResult<T> runConcurrently(Callable<T> first, Callable<T> second) throws Exception {
        try (var executor = Executors.newFixedThreadPool(2)) {
            var barrier = new CyclicBarrier(2);
            List<Callable<T>> tasks = List.of(
                    () -> {
                        barrier.await(10, TimeUnit.SECONDS);
                        return first.call();
                    },
                    () -> {
                        barrier.await(10, TimeUnit.SECONDS);
                        return second.call();
                    }
            );
            var values = new ArrayList<T>();
            var errors = new ArrayList<Throwable>();
            for (var future : executor.invokeAll(tasks)) {
                try {
                    values.add(future.get());
                } catch (Exception error) {
                    errors.add(error.getCause() == null ? error : error.getCause());
                }
            }
            return new ConcurrentResult<>(values, errors);
        }
    }

    private record ConcurrentResult<T>(List<T> values, List<Throwable> errors) {
    }
}
