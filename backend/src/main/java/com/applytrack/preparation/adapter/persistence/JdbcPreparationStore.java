package com.applytrack.preparation.adapter.persistence;

import com.applytrack.files.application.ReadyFileQuery;
import com.applytrack.preparation.application.CaptureInput;
import com.applytrack.preparation.application.PreparationFailure;
import com.applytrack.preparation.application.PreparationStore;
import com.applytrack.preparation.application.QuestionInput;
import com.applytrack.preparation.application.ReplaceQuestionsInput;
import com.applytrack.preparation.application.StoredCapture;
import com.applytrack.preparation.application.StoredPreparation;
import com.applytrack.preparation.application.StoredQuestion;
import com.applytrack.preparation.domain.CaptureImageMedia;
import com.applytrack.preparation.domain.PreparationLimits;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

@Component
public class JdbcPreparationStore implements PreparationStore {
    private final JdbcTemplate jdbc;
    private final ReadyFileQuery files;
    private final TransactionTemplate write;

    public JdbcPreparationStore(JdbcTemplate jdbc, PlatformTransactionManager manager, ReadyFileQuery files) {
        this.jdbc = jdbc;
        this.files = files;
        this.write = new TransactionTemplate(manager);
        this.write.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.write.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public StoredPreparation visible(UUID owner, UUID applicationId) {
        requireVisibleApplication(owner, applicationId);
        return load(owner, applicationId);
    }

    public CaptureCreatedSnapshot addCapture(UUID owner, UUID applicationId, CaptureInput input) {
        try {
            return write.execute(tx -> addCaptureLocked(owner, applicationId, input));
        } catch (DataIntegrityViolationException error) {
            requireVisibleApplication(owner, applicationId);
            var replay = findCaptureByRequest(applicationId, input.requestId());
            if (replay.isPresent()) {
                return replayCapture(owner, applicationId, replay.get(), input);
            }
            if (findCaptureByFile(applicationId, input.fileId()).isPresent()) {
                throw new PreparationFailure.CaptureExists();
            }
            throw error;
        }
    }

    public StoredPreparation hideCapture(UUID owner, UUID applicationId, UUID captureId, long revision) {
        return write.execute(tx -> hideCaptureLocked(owner, applicationId, captureId, revision));
    }

    public StoredPreparation replaceQuestions(UUID owner, UUID applicationId, ReplaceQuestionsInput input) {
        try {
            return write.execute(tx -> replaceQuestionsLocked(owner, applicationId, input));
        } catch (DataIntegrityViolationException error) {
            requireVisibleApplication(owner, applicationId);
            if (foreignQuestionCollision(applicationId, input.questions())) {
                throw new PreparationFailure.Invalid();
            }
            throw error;
        }
    }

    private CaptureCreatedSnapshot addCaptureLocked(UUID owner, UUID applicationId, CaptureInput input) {
        var application = lockVisibleApplication(owner, applicationId);
        var replay = findCaptureByRequest(applicationId, input.requestId());
        if (replay.isPresent()) {
            return replayCapture(owner, applicationId, replay.get(), input);
        }
        requirePreparing(application);
        requireRevision(application, input.revision());
        requireCaptureImage(owner, input.fileId());
        if (findCaptureByFile(applicationId, input.fileId()).isPresent()) {
            throw new PreparationFailure.CaptureExists();
        }
        if (activeCaptureCount(applicationId) >= PreparationLimits.MAX_ACTIVE_CAPTURES) {
            throw new PreparationFailure.CaptureLimitReached();
        }
        UUID captureId = UUID.randomUUID();
        int position = nextCapturePosition(applicationId);
        jdbc.update("""
                insert into question_capture(
                    id, application_id, owner_id, file_asset_id, request_id, position, created_at)
                values (?, ?, ?, ?, ?, ?, ?)
                """, captureId, applicationId, owner, input.fileId(), input.requestId(), position, nowMicros());
        incrementPreparationRevision(owner, applicationId);
        return new CaptureCreatedSnapshot(captureId, load(owner, applicationId));
    }

    private CaptureCreatedSnapshot replayCapture(
            UUID owner,
            UUID applicationId,
            StoredCapture existing,
            CaptureInput input
    ) {
        if (!existing.fileId().equals(input.fileId())) {
            throw new PreparationFailure.RequestConflict();
        }
        return new CaptureCreatedSnapshot(existing.id(), load(owner, applicationId));
    }

    private StoredPreparation hideCaptureLocked(UUID owner, UUID applicationId, UUID captureId, long revision) {
        var application = lockVisibleApplication(owner, applicationId);
        var capture = findOwnedCapture(owner, applicationId, captureId)
                .orElseThrow(PreparationFailure.MissingCapture::new);
        if (capture.removed()) {
            return load(owner, applicationId);
        }
        requirePreparing(application);
        requireRevision(application, revision);
        jdbc.update("""
                update question_capture
                set removed_at = ?
                where id = ? and application_id = ? and owner_id = ? and removed_at is null
                """, nowMicros(), captureId, applicationId, owner);
        incrementPreparationRevision(owner, applicationId);
        return load(owner, applicationId);
    }

    private StoredPreparation replaceQuestionsLocked(UUID owner, UUID applicationId, ReplaceQuestionsInput input) {
        var application = lockVisibleApplication(owner, applicationId);
        var current = loadActiveQuestions(applicationId);
        if (sameQuestions(current, input.questions())) {
            return load(owner, applicationId);
        }
        requirePreparing(application);
        requireRevision(application, input.revision());
        requireQuestionsBelongToApplication(applicationId, input.questions());
        hideActiveQuestions(owner, applicationId);
        int position = 1;
        var now = nowMicros();
        for (QuestionInput question : input.questions()) {
            upsertQuestion(owner, applicationId, question, position, now);
            position++;
        }
        incrementPreparationRevision(owner, applicationId);
        return load(owner, applicationId);
    }

    private void requireQuestionsBelongToApplication(UUID applicationId, List<QuestionInput> questions) {
        for (QuestionInput question : questions) {
            var existingApplication = findQuestionApplication(question.id());
            if (existingApplication.isPresent() && !existingApplication.get().equals(applicationId)) {
                throw new PreparationFailure.Invalid();
            }
        }
    }

    private boolean foreignQuestionCollision(UUID applicationId, List<QuestionInput> questions) {
        for (QuestionInput question : questions) {
            var existingApplication = findQuestionApplication(question.id());
            if (existingApplication.isPresent() && !existingApplication.get().equals(applicationId)) {
                return true;
            }
        }
        return false;
    }

    private void hideActiveQuestions(UUID owner, UUID applicationId) {
        var now = nowMicros();
        jdbc.update("""
                update question
                set removed_at = ?, updated_at = ?
                where application_id = ? and owner_id = ? and removed_at is null
                """, now, now, applicationId, owner);
    }

    private void upsertQuestion(UUID owner, UUID applicationId, QuestionInput question, int position, OffsetDateTime now) {
        int updated = jdbc.update("""
                update question
                set position = ?, prompt = ?, limit_value = ?, limit_unit = ?, space_policy = ?,
                    confirmed = ?, removed_at = null, updated_at = ?
                where id = ? and application_id = ? and owner_id = ?
                """,
                position,
                question.prompt(),
                question.limitValue(),
                question.limitUnit(),
                question.spacePolicy(),
                question.confirmed(),
                now,
                question.id(),
                applicationId,
                owner
        );
        if (updated == 0) {
            jdbc.update("""
                    insert into question(
                        id, application_id, owner_id, position, prompt, limit_value, limit_unit,
                        space_policy, confirmed, created_at, updated_at)
                    values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    question.id(),
                    applicationId,
                    owner,
                    position,
                    question.prompt(),
                    question.limitValue(),
                    question.limitUnit(),
                    question.spacePolicy(),
                    question.confirmed(),
                    now,
                    now
            );
        }
    }

    private boolean sameQuestions(List<StoredQuestion> current, List<QuestionInput> incoming) {
        if (current.size() != incoming.size()) {
            return false;
        }
        for (int index = 0; index < current.size(); index++) {
            var stored = current.get(index);
            var input = incoming.get(index);
            if (!stored.id().equals(input.id())
                    || !stored.prompt().equals(input.prompt())
                    || !Objects.equals(stored.limitValue(), input.limitValue())
                    || !stored.limitUnit().equals(input.limitUnit())
                    || !stored.spacePolicy().equals(input.spacePolicy())
                    || stored.confirmed() != input.confirmed()) {
                return false;
            }
        }
        return true;
    }

    private void requireCaptureImage(UUID owner, UUID fileId) {
        var file = files.requireReady(owner, fileId);
        try {
            CaptureImageMedia.requireAccepted(file.mediaType());
        } catch (IllegalArgumentException error) {
            throw new PreparationFailure.Invalid();
        }
    }

    private StoredPreparation load(UUID owner, UUID applicationId) {
        var application = findVisibleApplication(owner, applicationId)
                .orElseThrow(PreparationFailure.MissingApplication::new);
        return new StoredPreparation(
                application.id(),
                owner,
                application.submissionStatus(),
                application.preparationRevision(),
                loadActiveCaptures(applicationId),
                loadActiveQuestions(applicationId)
        );
    }

    private List<StoredCapture> loadActiveCaptures(UUID applicationId) {
        return jdbc.query("""
                select id, application_id, owner_id, file_asset_id, request_id, position, removed_at, created_at
                from question_capture
                where application_id = ? and removed_at is null
                order by position, id
                """, this::mapCapture, applicationId);
    }

    private List<StoredQuestion> loadActiveQuestions(UUID applicationId) {
        return jdbc.query("""
                select id, application_id, position, prompt, limit_value, limit_unit, space_policy, confirmed
                from question
                where application_id = ? and removed_at is null
                order by position, id
                """, this::mapQuestion, applicationId);
    }

    private Optional<StoredCapture> findCaptureByRequest(UUID applicationId, UUID requestId) {
        var rows = jdbc.query("""
                select id, application_id, owner_id, file_asset_id, request_id, position, removed_at, created_at
                from question_capture
                where application_id = ? and request_id = ?
                """, this::mapCapture, applicationId, requestId);
        return rows.stream().findFirst();
    }

    private Optional<StoredCapture> findCaptureByFile(UUID applicationId, UUID fileId) {
        var rows = jdbc.query("""
                select id, application_id, owner_id, file_asset_id, request_id, position, removed_at, created_at
                from question_capture
                where application_id = ? and file_asset_id = ?
                """, this::mapCapture, applicationId, fileId);
        return rows.stream().findFirst();
    }

    private Optional<StoredCapture> findOwnedCapture(UUID owner, UUID applicationId, UUID captureId) {
        var rows = jdbc.query("""
                select id, application_id, owner_id, file_asset_id, request_id, position, removed_at, created_at
                from question_capture
                where id = ? and application_id = ? and owner_id = ?
                """, this::mapCapture, captureId, applicationId, owner);
        return rows.stream().findFirst();
    }

    private Optional<UUID> findQuestionApplication(UUID questionId) {
        var rows = jdbc.query(
                "select application_id from question where id = ?",
                (row, index) -> row.getObject("application_id", UUID.class),
                questionId
        );
        return rows.stream().findFirst();
    }

    private int activeCaptureCount(UUID applicationId) {
        Integer count = jdbc.queryForObject(
                "select count(*) from question_capture where application_id = ? and removed_at is null",
                Integer.class,
                applicationId
        );
        return count == null ? 0 : count;
    }

    private int nextCapturePosition(UUID applicationId) {
        Integer max = jdbc.queryForObject(
                "select coalesce(max(position), 0) from question_capture where application_id = ?",
                Integer.class,
                applicationId
        );
        return (max == null ? 0 : max) + 1;
    }

    private void incrementPreparationRevision(UUID owner, UUID applicationId) {
        jdbc.update("""
                update job_application
                set preparation_revision = preparation_revision + 1
                where id = ? and owner_id = ?
                """, applicationId, owner);
    }

    private void requireVisibleApplication(UUID owner, UUID applicationId) {
        if (findVisibleApplication(owner, applicationId).isEmpty()) {
            throw new PreparationFailure.MissingApplication();
        }
    }

    private ApplicationLock lockVisibleApplication(UUID owner, UUID applicationId) {
        var rows = jdbc.query("""
                select id, submission_status, preparation_revision
                from job_application
                where id = ? and owner_id = ? and trashed_at is null
                for update
                """, this::mapApplication, applicationId, owner);
        if (rows.isEmpty()) {
            throw new PreparationFailure.MissingApplication();
        }
        return rows.getFirst();
    }

    private Optional<ApplicationLock> findVisibleApplication(UUID owner, UUID applicationId) {
        var rows = jdbc.query("""
                select id, submission_status, preparation_revision
                from job_application
                where id = ? and owner_id = ? and trashed_at is null
                """, this::mapApplication, applicationId, owner);
        return rows.stream().findFirst();
    }

    private static void requirePreparing(ApplicationLock application) {
        if (!"PREPARING".equals(application.submissionStatus())) {
            throw new PreparationFailure.Closed();
        }
    }

    private static void requireRevision(ApplicationLock application, long expected) {
        if (application.preparationRevision() != expected) {
            throw new PreparationFailure.RevisionConflict();
        }
    }

    private ApplicationLock mapApplication(ResultSet row, int index) throws SQLException {
        return new ApplicationLock(
                row.getObject("id", UUID.class),
                row.getString("submission_status"),
                row.getLong("preparation_revision")
        );
    }

    private StoredCapture mapCapture(ResultSet row, int index) throws SQLException {
        return new StoredCapture(
                row.getObject("id", UUID.class),
                row.getObject("application_id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getObject("file_asset_id", UUID.class),
                row.getObject("request_id", UUID.class),
                row.getInt("position"),
                row.getObject("removed_at", OffsetDateTime.class),
                row.getObject("created_at", OffsetDateTime.class)
        );
    }

    private StoredQuestion mapQuestion(ResultSet row, int index) throws SQLException {
        Integer limitValue = row.getObject("limit_value", Integer.class);
        return new StoredQuestion(
                row.getObject("id", UUID.class),
                row.getObject("application_id", UUID.class),
                row.getInt("position"),
                row.getString("prompt"),
                limitValue,
                row.getString("limit_unit"),
                row.getString("space_policy"),
                row.getBoolean("confirmed")
        );
    }

    private static OffsetDateTime nowMicros() {
        return OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
    }

    private record ApplicationLock(UUID id, String submissionStatus, long preparationRevision) {
    }
}
