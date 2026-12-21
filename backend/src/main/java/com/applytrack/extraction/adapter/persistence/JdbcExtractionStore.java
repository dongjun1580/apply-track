package com.applytrack.extraction.adapter.persistence;

import com.applytrack.extraction.application.ClaimedJob;
import com.applytrack.extraction.application.CreateExtractionInput;
import com.applytrack.extraction.application.CreateExtractionResult;
import com.applytrack.extraction.application.ExtractionFailure;
import com.applytrack.extraction.application.ExtractionPage;
import com.applytrack.extraction.application.ExtractionStore;
import com.applytrack.extraction.application.ExtractionViews;
import com.applytrack.extraction.application.SourceSnapshot;
import com.applytrack.extraction.application.StoredExtraction;
import com.applytrack.extraction.domain.ExtractionFailureCodes;
import com.applytrack.extraction.domain.ExtractionLimits;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

@Component
public class JdbcExtractionStore implements ExtractionStore {
    private static final String SELECT = """
            select id, owner_id, kind, document_id, document_version_id, file_asset_id, version_no,
                   original_name, media_type, file_size, file_created_at, request_id, creation_fingerprint,
                   retry_of, status, engine, pipeline_version, char_count, page_count,
                   completeness, warnings, failure_code, reviewed, revision, reviewed_at,
                   created_at, started_at, finished_at
            from content_extraction
            """;

    private final JdbcTemplate jdbc;
    private final TransactionTemplate write;

    public JdbcExtractionStore(JdbcTemplate jdbc, PlatformTransactionManager manager) {
        this.jdbc = jdbc;
        this.write = new TransactionTemplate(manager);
        this.write.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.write.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public Optional<SourceSnapshot> findOwnedReadySource(UUID owner, UUID documentVersionId) {
        var rows = jdbc.query("""
                select v.id, v.document_id, v.owner_id, v.file_asset_id, v.version_no,
                       f.original_name, f.media_type, f.size_bytes, f.created_at
                from document_version v
                join file_asset f on f.id = v.file_asset_id and f.owner_id = v.owner_id
                where v.id = ? and v.owner_id = ? and f.status = 'READY'
                """, this::mapSource, documentVersionId, owner);
        return rows.stream()
                .filter(source -> ExtractionLimits.acceptedMedia(source.mediaType()))
                .findFirst();
    }

    public Optional<StoredExtraction> findByOwnerKindRequest(UUID owner, String kind, UUID requestId) {
        var rows = jdbc.query(SELECT + " where owner_id = ? and kind = ? and request_id = ?",
                this::mapStored, owner, kind, requestId);
        return rows.stream().findFirst();
    }

    public Optional<StoredExtraction> findOwned(UUID owner, UUID extractionId) {
        var rows = jdbc.query(
                SELECT + " where id = ? and owner_id = ? and kind = 'DOCUMENT_TEXT'",
                this::mapStored,
                extractionId,
                owner
        );
        return rows.stream().findFirst();
    }

    public Optional<StoredExtraction> findById(UUID extractionId) {
        var rows = jdbc.query(SELECT + " where id = ?", this::mapStored, extractionId);
        return rows.stream().findFirst();
    }

    public ExtractionPage listOwnedVersion(UUID owner, UUID documentVersionId, int page, int size) {
        Long total = jdbc.queryForObject("""
                select count(*) from content_extraction
                where owner_id = ? and document_version_id = ? and kind = 'DOCUMENT_TEXT'
                """, Long.class, owner, documentVersionId);
        long totalElements = total == null ? 0 : total;
        List<StoredExtraction> rows = jdbc.query(SELECT + """
                where owner_id = ? and document_version_id = ? and kind = 'DOCUMENT_TEXT'
                order by created_at desc, id asc
                limit ? offset ?
                """, this::mapStored, owner, documentVersionId, size, (long) page * size);
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / size);
        return new ExtractionPage(
                rows.stream().map(ExtractionViews::view).toList(),
                page,
                size,
                totalElements,
                totalPages
        );
    }

    public Optional<String> findSucceededText(UUID owner, UUID extractionId) {
        var rows = jdbc.query("""
                select extracted_text from content_extraction
                where id = ? and owner_id = ? and status = 'SUCCEEDED' and kind = 'DOCUMENT_TEXT'
                """, (row, index) -> row.getString("extracted_text"), extractionId, owner);
        return rows.stream().findFirst();
    }

    public CreateExtractionResult insertNew(
            UUID owner,
            UUID documentVersionId,
            CreateExtractionInput input,
            String fingerprint,
            String engine,
            OffsetDateTime now
    ) {
        try {
            return write.execute(tx -> insertLocked(owner, documentVersionId, input, fingerprint, engine, now));
        } catch (DataIntegrityViolationException error) {
            var replay = findByOwnerKindRequest(owner, ExtractionLimits.KIND, input.requestId());
            if (replay.isPresent()) {
                if (!fingerprint.equals(replay.get().creationFingerprint())) {
                    throw new ExtractionFailure.RequestConflict();
                }
                return new CreateExtractionResult(ExtractionViews.view(replay.get()), false);
            }
            if (hasActive(owner, documentVersionId)) {
                throw new ExtractionFailure.InProgress();
            }
            throw error;
        }
    }

    public Optional<ClaimedJob> claimNext(OffsetDateTime now) {
        return Optional.ofNullable(write.execute(tx -> claimLocked(now)));
    }

    public boolean completeSuccess(
            ClaimedJob job,
            String text,
            int charCount,
            Integer pageCount,
            List<String> warnings,
            OffsetDateTime now
    ) {
        Integer updated = write.execute(tx -> jdbc.update("""
                update content_extraction
                   set status = 'SUCCEEDED',
                       extracted_text = ?,
                       char_count = ?,
                       page_count = ?,
                       completeness = 'UNVERIFIED',
                       warnings = ?,
                       failure_code = null,
                       finished_at = ?,
                       claim_token = null,
                       lease_until = null
                 where id = ?
                   and claim_token = ?
                   and claim_generation = ?
                   and status = 'RUNNING'
                   and lease_until > ?
                """,
                text,
                charCount,
                pageCount,
                WarningsJson.encode(warnings),
                now,
                job.id(),
                job.claimToken(),
                job.claimGeneration(),
                now
        ));
        return updated != null && updated == 1;
    }

    public boolean completeFailure(ClaimedJob job, String failureCode, OffsetDateTime now) {
        Integer updated = write.execute(tx -> jdbc.update("""
                update content_extraction
                   set status = 'FAILED',
                       extracted_text = null,
                       char_count = null,
                       page_count = null,
                       completeness = null,
                       warnings = '[]',
                       failure_code = ?,
                       finished_at = ?,
                       claim_token = null,
                       lease_until = null
                 where id = ?
                   and claim_token = ?
                   and claim_generation = ?
                   and status = 'RUNNING'
                   and lease_until > ?
                """,
                ExtractionFailureCodes.safe(failureCode),
                now,
                job.id(),
                job.claimToken(),
                job.claimGeneration(),
                now
        ));
        return updated != null && updated == 1;
    }

    public StoredExtraction review(UUID owner, UUID extractionId, long revision, OffsetDateTime now) {
        return write.execute(tx -> reviewLocked(owner, extractionId, revision, now));
    }

    private CreateExtractionResult insertLocked(
            UUID owner,
            UUID documentVersionId,
            CreateExtractionInput input,
            String fingerprint,
            String engine,
            OffsetDateTime now
    ) {
        lockOwner(owner);
        var existing = findByOwnerKindRequest(owner, ExtractionLimits.KIND, input.requestId());
        if (existing.isPresent()) {
            if (!fingerprint.equals(existing.get().creationFingerprint())) {
                throw new ExtractionFailure.RequestConflict();
            }
            return new CreateExtractionResult(ExtractionViews.view(existing.get()), false);
        }
        SourceSnapshot source = findOwnedReadySource(owner, documentVersionId)
                .orElseThrow(ExtractionFailure.MissingVersion::new);
        requireRetry(owner, source.documentVersionId(), input.retryOf());
        if (hasActive(owner, source.documentVersionId())) {
            throw new ExtractionFailure.InProgress();
        }
        Integer pending = jdbc.queryForObject("""
                select count(*) from content_extraction
                where owner_id = ? and status in ('QUEUED', 'RUNNING')
                """, Integer.class, owner);
        if (pending != null && pending >= ExtractionLimits.MAX_PENDING_PER_OWNER) {
            throw new ExtractionFailure.RateLimited();
        }
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into content_extraction(
                    id, owner_id, kind, document_id, document_version_id, file_asset_id, version_no,
                    original_name, media_type, file_size, file_created_at, request_id, creation_fingerprint,
                    retry_of, status, engine, pipeline_version, warnings, reviewed, revision, created_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'QUEUED', ?, ?, '[]', false, 0, ?)
                """,
                id,
                owner,
                ExtractionLimits.KIND,
                source.documentId(),
                source.documentVersionId(),
                source.fileId(),
                source.versionNo(),
                source.originalName(),
                source.mediaType(),
                source.fileSize(),
                Timestamp.from(source.fileCreatedAt()),
                input.requestId(),
                fingerprint,
                input.retryOf(),
                engine,
                ExtractionLimits.PIPELINE_VERSION,
                now
        );
        return new CreateExtractionResult(
                ExtractionViews.view(findOwned(owner, id).orElseThrow(ExtractionFailure.MissingExtraction::new)),
                true
        );
    }

    private ClaimedJob claimLocked(OffsetDateTime now) {
        for (int i = 0; i < 32; i++) {
            var rows = jdbc.query("""
                    select id, owner_id, file_asset_id, media_type, status, attempt_count, lease_until,
                           kind, application_id, capture_id
                    from content_extraction
                    where status = 'QUEUED'
                       or (status = 'RUNNING' and lease_until <= ?)
                    order by created_at, id
                    for update skip locked
                    limit 1
                    """, (row, index) -> new Candidate(
                    row.getObject("id", UUID.class),
                    row.getObject("owner_id", UUID.class),
                    row.getObject("file_asset_id", UUID.class),
                    row.getString("media_type"),
                    row.getString("status"),
                    row.getInt("attempt_count"),
                    row.getString("kind"),
                    row.getObject("application_id", UUID.class),
                    row.getObject("capture_id", UUID.class)
            ), now);
            if (rows.isEmpty()) {
                return null;
            }
            Candidate candidate = rows.getFirst();
            if ("RUNNING".equals(candidate.status()) && candidate.attemptCount() >= ExtractionLimits.MAX_CLAIMS) {
                jdbc.update("""
                        update content_extraction
                           set status = 'FAILED',
                               failure_code = ?,
                               finished_at = ?,
                               claim_token = null,
                               lease_until = null,
                               extracted_text = null,
                               char_count = null,
                               page_count = null,
                               completeness = null,
                               warnings = '[]'
                         where id = ?
                           and status = 'RUNNING'
                           and lease_until <= ?
                           and attempt_count >= ?
                        """,
                        ExtractionFailureCodes.WORKER_INTERRUPTED,
                        now,
                        candidate.id(),
                        now,
                        ExtractionLimits.MAX_CLAIMS
                );
                continue;
            }
            UUID token = UUID.randomUUID();
            OffsetDateTime leaseUntil = now.plus(ExtractionLimits.LEASE);
            var claimed = jdbc.query("""
                    update content_extraction
                       set status = 'RUNNING',
                           claim_token = ?,
                           claim_generation = claim_generation + 1,
                           attempt_count = attempt_count + 1,
                           lease_until = ?,
                           started_at = coalesce(started_at, ?)
                     where id = ?
                    returning id, owner_id, file_asset_id, media_type, claim_token, claim_generation,
                              kind, application_id, capture_id
                    """, (row, index) -> new ClaimedJob(
                    row.getObject("id", UUID.class),
                    row.getObject("owner_id", UUID.class),
                    row.getObject("file_asset_id", UUID.class),
                    row.getString("media_type"),
                    row.getObject("claim_token", UUID.class),
                    row.getLong("claim_generation"),
                    row.getString("kind"),
                    row.getObject("application_id", UUID.class),
                    row.getObject("capture_id", UUID.class)
            ), token, leaseUntil, now, candidate.id());
            if (!claimed.isEmpty()) {
                return claimed.getFirst();
            }
        }
        return null;
    }

    private StoredExtraction reviewLocked(UUID owner, UUID extractionId, long revision, OffsetDateTime now) {
        var rows = jdbc.query(
                SELECT + " where id = ? and owner_id = ? and kind = 'DOCUMENT_TEXT' for update",
                this::mapStored,
                extractionId,
                owner
        );
        if (rows.isEmpty()) {
            throw new ExtractionFailure.MissingExtraction();
        }
        StoredExtraction stored = rows.getFirst();
        if (!"SUCCEEDED".equals(stored.status())) {
            throw new ExtractionFailure.NotSucceeded();
        }
        if (stored.reviewed()) {
            return stored;
        }
        if (stored.revision() != revision) {
            throw new ExtractionFailure.RevisionConflict();
        }
        if (stored.revision() == Long.MAX_VALUE) {
            throw new ExtractionFailure.RevisionConflict();
        }
        jdbc.update("""
                update content_extraction
                   set reviewed = true, reviewed_at = ?, revision = revision + 1
                 where id = ? and owner_id = ? and status = 'SUCCEEDED' and reviewed = false
                """, now, extractionId, owner);
        return findOwned(owner, extractionId).orElseThrow(ExtractionFailure.MissingExtraction::new);
    }

    private void requireRetry(UUID owner, UUID documentVersionId, UUID retryOf) {
        if (retryOf == null) {
            return;
        }
        var rows = jdbc.query(SELECT + " where id = ?", this::mapStored, retryOf);
        if (rows.isEmpty()) {
            throw new ExtractionFailure.MissingExtraction();
        }
        StoredExtraction previous = rows.getFirst();
        if (!owner.equals(previous.ownerId())
                || !ExtractionLimits.KIND.equals(previous.kind())
                || !documentVersionId.equals(previous.documentVersionId())) {
            throw new ExtractionFailure.MissingExtraction();
        }
        if (!"FAILED".equals(previous.status())) {
            throw new ExtractionFailure.InvalidRetry();
        }
    }

    private boolean hasActive(UUID owner, UUID documentVersionId) {
        Integer count = jdbc.queryForObject("""
                select count(*) from content_extraction
                where owner_id = ? and document_version_id = ? and status in ('QUEUED', 'RUNNING')
                """, Integer.class, owner, documentVersionId);
        return count != null && count > 0;
    }

    private void lockOwner(UUID owner) {
        var rows = jdbc.query("select id from app_user where id = ? for update",
                (row, index) -> row.getObject("id", UUID.class), owner);
        if (rows.isEmpty()) {
            throw new ExtractionFailure.MissingVersion();
        }
    }

    private SourceSnapshot mapSource(ResultSet row, int index) throws SQLException {
        Timestamp created = row.getTimestamp("created_at");
        Instant createdAt = created == null ? Instant.EPOCH : created.toInstant();
        return new SourceSnapshot(
                row.getObject("id", UUID.class),
                row.getObject("document_id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getObject("file_asset_id", UUID.class),
                row.getInt("version_no"),
                row.getString("original_name"),
                row.getString("media_type"),
                row.getLong("size_bytes"),
                createdAt
        );
    }

    private StoredExtraction mapStored(ResultSet row, int index) throws SQLException {
        Timestamp fileCreated = row.getTimestamp("file_created_at");
        return new StoredExtraction(
                row.getObject("id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getString("kind"),
                row.getObject("document_id", UUID.class),
                row.getObject("document_version_id", UUID.class),
                row.getObject("file_asset_id", UUID.class),
                versionNo(row),
                row.getString("original_name"),
                row.getString("media_type"),
                row.getLong("file_size"),
                fileCreated == null ? Instant.EPOCH : fileCreated.toInstant(),
                row.getObject("request_id", UUID.class),
                row.getString("creation_fingerprint"),
                row.getObject("retry_of", UUID.class),
                row.getString("status"),
                row.getString("engine"),
                row.getString("pipeline_version"),
                (Integer) row.getObject("char_count"),
                (Integer) row.getObject("page_count"),
                row.getString("completeness"),
                WarningsJson.decode(row.getString("warnings")),
                row.getString("failure_code"),
                row.getBoolean("reviewed"),
                row.getLong("revision"),
                row.getObject("reviewed_at", OffsetDateTime.class),
                row.getObject("created_at", OffsetDateTime.class),
                row.getObject("started_at", OffsetDateTime.class),
                row.getObject("finished_at", OffsetDateTime.class)
        );
    }

    private static int versionNo(ResultSet row) throws SQLException {
        Integer value = (Integer) row.getObject("version_no");
        return value == null ? 0 : value;
    }

    private record Candidate(
            UUID id,
            UUID ownerId,
            UUID fileId,
            String mediaType,
            String status,
            int attemptCount,
            String kind,
            UUID applicationId,
            UUID captureId
    ) {
    }
}
