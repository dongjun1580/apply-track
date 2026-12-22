package com.applytrack.extraction.adapter.persistence;

import com.applytrack.extraction.application.CaptureExtractionPage;
import com.applytrack.extraction.application.CaptureExtractionStore;
import com.applytrack.extraction.application.CaptureHistoryItem;
import com.applytrack.extraction.application.CaptureHistoryPage;
import com.applytrack.extraction.application.CaptureExtractionViews;
import com.applytrack.extraction.application.CaptureParentSnapshot;
import com.applytrack.extraction.application.CaptureSourceSnapshot;
import com.applytrack.extraction.application.CreateCaptureExtractionResult;
import com.applytrack.extraction.application.CreateExtractionInput;
import com.applytrack.extraction.application.ExtractionFailure;
import com.applytrack.extraction.application.StoredCaptureExtraction;
import com.applytrack.extraction.domain.CaptureOcrLimits;
import com.applytrack.extraction.domain.ExtractionLimits;
import com.applytrack.files.application.FileInfo;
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
public class JdbcCaptureExtractionStore implements CaptureExtractionStore {
    private static final String SELECT = """
            select e.id, e.owner_id, e.application_id, e.capture_id, e.file_asset_id,
                   e.original_name, e.media_type, e.file_size, e.file_created_at, e.request_id,
                   e.creation_fingerprint, e.retry_of, e.status, e.engine, e.pipeline_version,
                   e.char_count, e.completeness, e.warnings, e.failure_code, e.revision,
                   e.created_at, e.started_at, e.finished_at,
                   (c.removed_at is not null) as source_hidden
            from content_extraction e
            join question_capture c
              on c.id = e.capture_id and c.application_id = e.application_id and c.owner_id = e.owner_id
            """;

    private final JdbcTemplate jdbc;
    private final TransactionTemplate write;

    public JdbcCaptureExtractionStore(JdbcTemplate jdbc, PlatformTransactionManager manager) {
        this.jdbc = jdbc;
        this.write = new TransactionTemplate(manager);
        this.write.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.write.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public Optional<CaptureParentSnapshot> findVisibleParent(UUID owner, UUID applicationId) {
        var rows = jdbc.query("""
                select id, owner_id, submission_status, trashed_at
                from job_application
                where id = ? and owner_id = ? and trashed_at is null
                """, (row, index) -> new CaptureParentSnapshot(
                row.getObject("id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getString("submission_status"),
                false
        ), applicationId, owner);
        return rows.stream().findFirst();
    }

    public Optional<CaptureSourceSnapshot> findCaptureSource(UUID owner, UUID applicationId, UUID captureId) {
        var rows = jdbc.query("""
                select c.application_id, c.id as capture_id, c.owner_id, c.file_asset_id, c.removed_at,
                       f.original_name, f.media_type, f.size_bytes, f.created_at, f.status as file_status,
                       a.submission_status, a.trashed_at
                from question_capture c
                join job_application a on a.id = c.application_id and a.owner_id = c.owner_id
                join file_asset f on f.id = c.file_asset_id and f.owner_id = c.owner_id
                where c.id = ? and c.application_id = ? and c.owner_id = ?
                """, this::mapSource, captureId, applicationId, owner);
        return rows.stream().findFirst();
    }

    public Optional<StoredCaptureExtraction> findByOwnerKindRequest(UUID owner, UUID requestId) {
        var rows = jdbc.query(
                SELECT + " where e.owner_id = ? and e.kind = ? and e.request_id = ?",
                this::mapStored,
                owner,
                CaptureOcrLimits.KIND,
                requestId
        );
        return rows.stream().findFirst();
    }

    public Optional<StoredCaptureExtraction> findOwned(UUID owner, UUID applicationId, UUID extractionId) {
        var rows = jdbc.query(
                SELECT + """
                         join job_application a on a.id = e.application_id and a.owner_id = e.owner_id
                         where e.id = ? and e.owner_id = ? and e.application_id = ?
                           and e.kind = ? and a.trashed_at is null
                        """,
                this::mapStored,
                extractionId,
                owner,
                applicationId,
                CaptureOcrLimits.KIND
        );
        return rows.stream().findFirst();
    }

    public Optional<StoredCaptureExtraction> findOwnedJob(UUID owner, UUID extractionId) {
        var rows = jdbc.query(
                SELECT + " where e.id = ? and e.owner_id = ? and e.kind = ?",
                this::mapStored,
                extractionId,
                owner,
                CaptureOcrLimits.KIND
        );
        return rows.stream().findFirst();
    }

    public CaptureExtractionPage listOwnedCapture(
            UUID owner,
            UUID applicationId,
            UUID captureId,
            int page,
            int size
    ) {
        Long total = jdbc.queryForObject("""
                select count(*) from content_extraction
                where owner_id = ? and application_id = ? and capture_id = ? and kind = ?
                """, Long.class, owner, applicationId, captureId, CaptureOcrLimits.KIND);
        long totalElements = total == null ? 0 : total;
        List<StoredCaptureExtraction> rows = jdbc.query(SELECT + """
                where e.owner_id = ? and e.application_id = ? and e.capture_id = ? and e.kind = ?
                order by e.created_at desc, e.id asc
                limit ? offset ?
                """, this::mapStored, owner, applicationId, captureId, CaptureOcrLimits.KIND, size, (long) page * size);
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / size);
        return new CaptureExtractionPage(
                rows.stream().map(CaptureExtractionViews::view).toList(),
                page,
                size,
                totalElements,
                totalPages
        );
    }

    public CaptureHistoryPage listCaptureHistory(UUID owner, UUID applicationId, int page, int size) {
        Long total = jdbc.queryForObject("""
                select count(*)
                from question_capture c
                where c.owner_id = ? and c.application_id = ?
                  and exists (select 1 from job_application a
                              where a.id = c.application_id and a.owner_id = c.owner_id and a.trashed_at is null)
                  and exists (
                      select 1
                      from content_extraction e
                      where e.owner_id = c.owner_id
                        and e.application_id = c.application_id
                        and e.capture_id = c.id
                        and e.file_asset_id = c.file_asset_id
                        and e.kind = ?
                  )
                """, Long.class, owner, applicationId, CaptureOcrLimits.KIND);
        long totalElements = total == null ? 0 : total;
        List<CaptureHistoryItem> rows = jdbc.query("""
                select c.id as capture_id, c.position, c.created_at,
                       (c.removed_at is not null) as source_hidden,
                       f.id as file_id, f.original_name, f.media_type, f.size_bytes,
                       f.created_at as file_created_at
                from question_capture c
                join file_asset f on f.id = c.file_asset_id and f.owner_id = c.owner_id
                where c.owner_id = ? and c.application_id = ?
                  and exists (select 1 from job_application a
                              where a.id = c.application_id and a.owner_id = c.owner_id and a.trashed_at is null)
                  and exists (
                      select 1
                      from content_extraction e
                      where e.owner_id = c.owner_id
                        and e.application_id = c.application_id
                        and e.capture_id = c.id
                        and e.file_asset_id = c.file_asset_id
                        and e.kind = ?
                  )
                order by c.created_at desc, c.id asc
                limit ? offset ?
                """, this::mapHistory, owner, applicationId, CaptureOcrLimits.KIND, size, (long) page * size);
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / size);
        return new CaptureHistoryPage(List.copyOf(rows), page, size, totalElements, totalPages);
    }

    public Optional<String> findSucceededText(UUID owner, UUID applicationId, UUID extractionId) {
        var rows = jdbc.query("""
                select e.extracted_text
                from content_extraction e
                join job_application a on a.id = e.application_id and a.owner_id = e.owner_id
                where e.id = ? and e.owner_id = ? and e.application_id = ?
                  and e.kind = ? and e.status = 'SUCCEEDED' and a.trashed_at is null
                """, (row, index) -> row.getString("extracted_text"),
                extractionId, owner, applicationId, CaptureOcrLimits.KIND);
        return rows.stream().findFirst();
    }

    public CreateCaptureExtractionResult insertNew(
            UUID owner,
            UUID applicationId,
            UUID captureId,
            CreateExtractionInput input,
            String fingerprint,
            String engine,
            OffsetDateTime now
    ) {
        try {
            return write.execute(tx -> insertLocked(
                    owner, applicationId, captureId, input, fingerprint, engine, now));
        } catch (DataIntegrityViolationException error) {
            var replay = findByOwnerKindRequest(owner, input.requestId());
            if (replay.isPresent()) {
                if (!fingerprint.equals(replay.get().creationFingerprint())) {
                    throw new ExtractionFailure.RequestConflict();
                }
                return new CreateCaptureExtractionResult(CaptureExtractionViews.view(replay.get()), false);
            }
            if (hasActive(owner, captureId)) {
                throw new ExtractionFailure.InProgress();
            }
            throw error;
        }
    }

    public boolean parentTrashed(UUID applicationId, UUID ownerId) {
        if (applicationId == null || ownerId == null) {
            return true;
        }
        var rows = jdbc.query("""
                select trashed_at from job_application
                where id = ? and owner_id = ?
                """, (row, index) -> row.getTimestamp("trashed_at"), applicationId, ownerId);
        return rows.isEmpty() || rows.getFirst() != null;
    }

    Optional<CaptureParentSnapshot> lockParent(UUID owner, UUID applicationId) {
        var rows = jdbc.query("""
                select id, owner_id, submission_status, trashed_at
                from job_application
                where id = ? and owner_id = ?
                for update
                """, (row, index) -> new CaptureParentSnapshot(
                row.getObject("id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getString("submission_status"),
                row.getTimestamp("trashed_at") != null
        ), applicationId, owner);
        if (rows.isEmpty() || rows.getFirst().trashed()) {
            return Optional.empty();
        }
        return Optional.of(rows.getFirst());
    }

    private CreateCaptureExtractionResult insertLocked(
            UUID owner,
            UUID applicationId,
            UUID captureId,
            CreateExtractionInput input,
            String fingerprint,
            String engine,
            OffsetDateTime now
    ) {
        var parent = lockParent(owner, applicationId)
                .orElseThrow(ExtractionFailure.MissingApplication::new);
        var existing = findByOwnerKindRequest(owner, input.requestId());
        if (existing.isPresent()) {
            if (!fingerprint.equals(existing.get().creationFingerprint())
                    || !applicationId.equals(existing.get().applicationId())
                    || !captureId.equals(existing.get().captureId())) {
                throw new ExtractionFailure.RequestConflict();
            }
            return new CreateCaptureExtractionResult(CaptureExtractionViews.view(existing.get()), false);
        }
        if (!"PREPARING".equals(parent.submissionStatus())) {
            throw new ExtractionFailure.Closed();
        }
        CaptureSourceSnapshot source = findCaptureSource(owner, applicationId, captureId)
                .orElseThrow(ExtractionFailure.MissingCapture::new);
        if (source.captureHidden() || source.applicationTrashed()
                || !source.fileReady()
                || !CaptureOcrLimits.acceptedMedia(source.mediaType())) {
            throw new ExtractionFailure.MissingCapture();
        }
        requireRetry(owner, captureId, input.retryOf());
        if (hasActive(owner, captureId)) {
            throw new ExtractionFailure.InProgress();
        }
        lockOwner(owner);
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
                    id, owner_id, kind, application_id, capture_id, file_asset_id,
                    original_name, media_type, file_size, file_created_at, request_id, creation_fingerprint,
                    retry_of, status, engine, pipeline_version, warnings, reviewed, revision, created_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'QUEUED', ?, ?, '[]', false, 0, ?)
                """,
                id,
                owner,
                CaptureOcrLimits.KIND,
                source.applicationId(),
                source.captureId(),
                source.fileId(),
                source.originalName(),
                source.mediaType(),
                source.fileSize(),
                Timestamp.from(source.fileCreatedAt()),
                input.requestId(),
                fingerprint,
                input.retryOf(),
                engine,
                CaptureOcrLimits.PIPELINE_VERSION,
                now
        );
        return new CreateCaptureExtractionResult(
                CaptureExtractionViews.view(findOwned(owner, applicationId, id)
                        .orElseThrow(ExtractionFailure.MissingExtraction::new)),
                true
        );
    }

    private void requireRetry(UUID owner, UUID captureId, UUID retryOf) {
        if (retryOf == null) {
            return;
        }
        var rows = jdbc.query(
                SELECT + " where e.id = ?",
                this::mapStored,
                retryOf
        );
        if (rows.isEmpty()) {
            throw new ExtractionFailure.MissingExtraction();
        }
        StoredCaptureExtraction previous = rows.getFirst();
        if (!owner.equals(previous.ownerId()) || !captureId.equals(previous.captureId())) {
            throw new ExtractionFailure.MissingExtraction();
        }
        if (!"FAILED".equals(previous.status())) {
            throw new ExtractionFailure.InvalidRetry();
        }
    }

    private boolean hasActive(UUID owner, UUID captureId) {
        Integer count = jdbc.queryForObject("""
                select count(*) from content_extraction
                where owner_id = ? and capture_id = ? and kind = ? and status in ('QUEUED', 'RUNNING')
                """, Integer.class, owner, captureId, CaptureOcrLimits.KIND);
        return count != null && count > 0;
    }

    private void lockOwner(UUID owner) {
        var rows = jdbc.query("select id from app_user where id = ? for update",
                (row, index) -> row.getObject("id", UUID.class), owner);
        if (rows.isEmpty()) {
            throw new ExtractionFailure.MissingApplication();
        }
    }

    private CaptureSourceSnapshot mapSource(ResultSet row, int index) throws SQLException {
        Timestamp created = row.getTimestamp("created_at");
        Instant createdAt = created == null ? Instant.EPOCH : created.toInstant();
        Long size = row.getObject("size_bytes") == null ? 0L : row.getLong("size_bytes");
        return new CaptureSourceSnapshot(
                row.getObject("application_id", UUID.class),
                row.getObject("capture_id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getObject("file_asset_id", UUID.class),
                row.getString("original_name"),
                row.getString("media_type"),
                size,
                createdAt,
                row.getTimestamp("removed_at") != null,
                row.getString("submission_status"),
                row.getTimestamp("trashed_at") != null,
                "READY".equals(row.getString("file_status"))
        );
    }

    private CaptureHistoryItem mapHistory(ResultSet row, int index) throws SQLException {
        Timestamp fileCreated = row.getTimestamp("file_created_at");
        return new CaptureHistoryItem(
                row.getObject("capture_id", UUID.class),
                row.getInt("position"),
                new FileInfo(
                        row.getObject("file_id", UUID.class),
                        row.getString("original_name"),
                        row.getString("media_type"),
                        row.getLong("size_bytes"),
                        fileCreated == null ? Instant.EPOCH : fileCreated.toInstant()
                ),
                row.getBoolean("source_hidden"),
                row.getObject("created_at", OffsetDateTime.class)
        );
    }

    private StoredCaptureExtraction mapStored(ResultSet row, int index) throws SQLException {
        Timestamp fileCreated = row.getTimestamp("file_created_at");
        return new StoredCaptureExtraction(
                row.getObject("id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getObject("application_id", UUID.class),
                row.getObject("capture_id", UUID.class),
                row.getObject("file_asset_id", UUID.class),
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
                row.getString("completeness"),
                WarningsJson.decode(row.getString("warnings")),
                row.getString("failure_code"),
                row.getLong("revision"),
                row.getObject("created_at", OffsetDateTime.class),
                row.getObject("started_at", OffsetDateTime.class),
                row.getObject("finished_at", OffsetDateTime.class),
                row.getBoolean("source_hidden")
        );
    }
}
