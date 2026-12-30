package com.applytrack.progress.adapter.persistence;

import com.applytrack.progress.application.CreateStageInput;
import com.applytrack.progress.application.ProgressFailure;
import com.applytrack.progress.application.ProgressStore;
import com.applytrack.progress.application.StagePage;
import com.applytrack.progress.application.StageView;
import com.applytrack.progress.application.StoredProgress;
import com.applytrack.progress.application.StoredStage;
import com.applytrack.progress.application.UpdateStageInput;
import java.sql.ResultSet;
import java.sql.SQLException;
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
public class JdbcProgressStore implements ProgressStore {
    // Only submitted applications can have snapshot fields. Legacy submissions may lack them.
    private static final String VISIBLE_PROGRESS = """
            select id, owner_id, submission_status, overall_status, overall_revision, overall_updated_at,
                   coalesce(submitted_company_name, company_name) as company_name,
                   coalesce(submitted_posting_title, posting_title) as posting_title
            from job_application
            where id = ? and owner_id = ? and trashed_at is null
            """;

    private final JdbcTemplate jdbc;
    private final TransactionTemplate write;

    public JdbcProgressStore(JdbcTemplate jdbc, PlatformTransactionManager manager) {
        this.jdbc = jdbc;
        this.write = new TransactionTemplate(manager);
        this.write.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.write.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public StoredProgress getProgress(UUID owner, UUID applicationId) {
        return findVisibleApplication(owner, applicationId)
                .orElseThrow(ProgressFailure.MissingApplication::new);
    }

    public StoredProgress updateOverall(
            UUID owner,
            UUID applicationId,
            long revision,
            String overallStatus,
            OffsetDateTime now
    ) {
        return write.execute(tx -> updateOverallLocked(owner, applicationId, revision, overallStatus, now));
    }

    public StagePage listStages(UUID owner, UUID applicationId, int page, int size) {
        requireVisibleApplication(owner, applicationId);
        Long total = jdbc.queryForObject("""
                select count(*) from application_stage
                where application_id = ? and owner_id = ? and hidden_at is null
                """, Long.class, applicationId, owner);
        long totalElements = total == null ? 0 : total;
        List<StageView> items = jdbc.query("""
                select id, application_id, kind, title, result, position, revision, hidden_at, created_at, updated_at
                from application_stage
                where application_id = ? and owner_id = ? and hidden_at is null
                order by position asc, id asc
                limit ? offset ?
                """, this::mapStageView, applicationId, owner, size, (long) page * size);
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / size);
        return new StagePage(items, page, size, totalElements, totalPages);
    }

    public StoredStage createStage(UUID owner, UUID applicationId, CreateStageInput input, OffsetDateTime now) {
        try {
            return write.execute(tx -> createStageLocked(owner, applicationId, input, now));
        } catch (DataIntegrityViolationException error) {
            requireVisibleApplication(owner, applicationId);
            var replay = findByRequest(owner, applicationId, input.requestId());
            if (replay.isPresent()) {
                return replayCreate(replay.get(), input);
            }
            throw error;
        }
    }

    public StoredStage updateStage(
            UUID owner,
            UUID applicationId,
            UUID stageId,
            UpdateStageInput input,
            OffsetDateTime now
    ) {
        return write.execute(tx -> updateStageLocked(owner, applicationId, stageId, input, now));
    }

    public void hideStage(UUID owner, UUID applicationId, UUID stageId, long revision, OffsetDateTime now) {
        write.executeWithoutResult(tx -> hideStageLocked(owner, applicationId, stageId, revision, now));
    }

    private StoredProgress updateOverallLocked(
            UUID owner,
            UUID applicationId,
            long revision,
            String overallStatus,
            OffsetDateTime now
    ) {
        StoredProgress application = lockVisibleApplication(owner, applicationId);
        if (application.overallStatus().equals(overallStatus)) {
            return application;
        }
        requireSubmitted(application);
        if (application.overallRevision() != revision) {
            throw new ProgressFailure.RevisionConflict();
        }
        int updated = jdbc.update("""
                update job_application
                set overall_status = ?, overall_revision = overall_revision + 1, overall_updated_at = ?
                where id = ? and owner_id = ? and trashed_at is null and overall_revision = ?
                """, overallStatus, now, applicationId, owner, revision);
        if (updated != 1) {
            throw new ProgressFailure.RevisionConflict();
        }
        return loadProgress(owner, applicationId);
    }

    private StoredStage createStageLocked(
            UUID owner,
            UUID applicationId,
            CreateStageInput input,
            OffsetDateTime now
    ) {
        StoredProgress application = lockVisibleApplication(owner, applicationId);
        var existing = findByRequest(application.ownerId(), applicationId, input.requestId());
        if (existing.isPresent()) {
            return replayCreate(existing.get(), input);
        }
        requireSubmitted(application);
        int nextPosition = nextPosition(application.ownerId(), applicationId);
        UUID stageId = UUID.randomUUID();
        jdbc.update("""
                insert into application_stage(
                    id, application_id, owner_id, request_id, creation_fingerprint,
                    kind, title, result, position, revision, created_at, updated_at, hidden_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, null)
                """,
                stageId,
                applicationId,
                application.ownerId(),
                input.requestId(),
                input.fingerprint(),
                input.kind(),
                input.title(),
                input.result(),
                nextPosition,
                now,
                now
        );
        return loadStage(application.ownerId(), applicationId, stageId);
    }

    private StoredStage updateStageLocked(
            UUID owner,
            UUID applicationId,
            UUID stageId,
            UpdateStageInput input,
            OffsetDateTime now
    ) {
        StoredProgress application = lockVisibleApplication(owner, applicationId);
        StoredStage stage = lockOwnedStage(application.ownerId(), applicationId, stageId);
        if (stage.hiddenAt() != null) {
            throw new ProgressFailure.MissingStage();
        }
        if (sameContent(stage, input)) {
            return stage;
        }
        requireSubmitted(application);
        if (stage.revision() != input.revision()) {
            throw new ProgressFailure.RevisionConflict();
        }
        int updated = jdbc.update("""
                update application_stage
                set kind = ?, title = ?, result = ?, revision = revision + 1, updated_at = ?
                where id = ? and application_id = ? and owner_id = ? and revision = ? and hidden_at is null
                """,
                input.kind(),
                input.title(),
                input.result(),
                now,
                stageId,
                applicationId,
                application.ownerId(),
                input.revision()
        );
        if (updated != 1) {
            throw new ProgressFailure.RevisionConflict();
        }
        return loadStage(application.ownerId(), applicationId, stageId);
    }

    private void hideStageLocked(
            UUID owner,
            UUID applicationId,
            UUID stageId,
            long revision,
            OffsetDateTime now
    ) {
        StoredProgress application = lockVisibleApplication(owner, applicationId);
        StoredStage stage = lockOwnedStage(application.ownerId(), applicationId, stageId);
        if (stage.hiddenAt() != null) {
            return;
        }
        requireSubmitted(application);
        if (stage.revision() != revision) {
            throw new ProgressFailure.RevisionConflict();
        }
        int updated = jdbc.update("""
                update application_stage
                set hidden_at = ?, updated_at = ?, revision = revision + 1
                where id = ? and application_id = ? and owner_id = ? and revision = ? and hidden_at is null
                """, now, now, stageId, applicationId, application.ownerId(), revision);
        if (updated != 1) {
            throw new ProgressFailure.RevisionConflict();
        }
    }

    private StoredStage replayCreate(StoredStage existing, CreateStageInput input) {
        if (!input.fingerprint().equals(existing.creationFingerprint())) {
            throw new ProgressFailure.RequestConflict();
        }
        return existing;
    }

    private int nextPosition(UUID owner, UUID applicationId) {
        Integer max = jdbc.queryForObject("""
                select max(position) from application_stage
                where application_id = ? and owner_id = ?
                """, Integer.class, applicationId, owner);
        int currentMax = max == null ? 0 : max;
        if (currentMax == Integer.MAX_VALUE) {
            throw new ProgressFailure.InvalidStage();
        }
        return currentMax + 1;
    }

    private static boolean sameContent(StoredStage stage, UpdateStageInput input) {
        return stage.kind().equals(input.kind())
                && stage.title().equals(input.title())
                && stage.result().equals(input.result());
    }

    private void requireVisibleApplication(UUID owner, UUID applicationId) {
        if (findVisibleApplication(owner, applicationId).isEmpty()) {
            throw new ProgressFailure.MissingApplication();
        }
    }

    private Optional<StoredProgress> findVisibleApplication(UUID owner, UUID applicationId) {
        var rows = jdbc.query(VISIBLE_PROGRESS, this::mapProgress, applicationId, owner);
        return rows.stream().findFirst();
    }

    private StoredProgress lockVisibleApplication(UUID owner, UUID applicationId) {
        var rows = jdbc.query(VISIBLE_PROGRESS + " for update", this::mapProgress, applicationId, owner);
        if (rows.isEmpty()) {
            throw new ProgressFailure.MissingApplication();
        }
        return rows.getFirst();
    }

    private StoredProgress loadProgress(UUID owner, UUID applicationId) {
        return findVisibleApplication(owner, applicationId)
                .orElseThrow(ProgressFailure.MissingApplication::new);
    }

    private Optional<StoredStage> findByRequest(UUID owner, UUID applicationId, UUID requestId) {
        var rows = jdbc.query("""
                select id, application_id, owner_id, request_id, creation_fingerprint,
                       kind, title, result, position, revision, hidden_at, created_at, updated_at
                from application_stage
                where application_id = ? and owner_id = ? and request_id = ?
                """, this::mapStage, applicationId, owner, requestId);
        return rows.stream().findFirst();
    }

    private StoredStage lockOwnedStage(UUID owner, UUID applicationId, UUID stageId) {
        var rows = jdbc.query("""
                select id, application_id, owner_id, request_id, creation_fingerprint,
                       kind, title, result, position, revision, hidden_at, created_at, updated_at
                from application_stage
                where id = ? and application_id = ? and owner_id = ?
                for update
                """, this::mapStage, stageId, applicationId, owner);
        if (rows.isEmpty()) {
            throw new ProgressFailure.MissingStage();
        }
        return rows.getFirst();
    }

    private StoredStage loadStage(UUID owner, UUID applicationId, UUID stageId) {
        var rows = jdbc.query("""
                select id, application_id, owner_id, request_id, creation_fingerprint,
                       kind, title, result, position, revision, hidden_at, created_at, updated_at
                from application_stage
                where id = ? and application_id = ? and owner_id = ?
                """, this::mapStage, stageId, applicationId, owner);
        if (rows.isEmpty()) {
            throw new ProgressFailure.MissingStage();
        }
        return rows.getFirst();
    }

    private static void requireSubmitted(StoredProgress application) {
        if (!"SUBMITTED".equals(application.submissionStatus())) {
            throw new ProgressFailure.NotSubmitted();
        }
    }

    private StoredProgress mapProgress(ResultSet row, int index) throws SQLException {
        return new StoredProgress(
                row.getObject("id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getString("company_name"),
                row.getString("posting_title"),
                row.getString("submission_status"),
                row.getString("overall_status"),
                row.getLong("overall_revision"),
                row.getObject("overall_updated_at", OffsetDateTime.class)
        );
    }

    private StoredStage mapStage(ResultSet row, int index) throws SQLException {
        return new StoredStage(
                row.getObject("id", UUID.class),
                row.getObject("application_id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getObject("request_id", UUID.class),
                row.getString("creation_fingerprint"),
                row.getString("kind"),
                row.getString("title"),
                row.getString("result"),
                row.getInt("position"),
                row.getLong("revision"),
                row.getObject("hidden_at", OffsetDateTime.class),
                row.getObject("created_at", OffsetDateTime.class),
                row.getObject("updated_at", OffsetDateTime.class)
        );
    }

    private StageView mapStageView(ResultSet row, int index) throws SQLException {
        return new StageView(
                row.getObject("id", UUID.class),
                row.getObject("application_id", UUID.class),
                row.getString("kind"),
                row.getString("title"),
                row.getString("result"),
                row.getInt("position"),
                row.getLong("revision"),
                row.getObject("hidden_at", OffsetDateTime.class),
                row.getObject("created_at", OffsetDateTime.class),
                row.getObject("updated_at", OffsetDateTime.class)
        );
    }
}
