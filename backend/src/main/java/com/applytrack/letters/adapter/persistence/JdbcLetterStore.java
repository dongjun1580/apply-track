package com.applytrack.letters.adapter.persistence;

import com.applytrack.letters.application.LetterAnswerView;
import com.applytrack.letters.application.LetterFailure;
import com.applytrack.letters.application.LetterPage;
import com.applytrack.letters.application.LetterPostingView;
import com.applytrack.letters.application.LetterStore;
import com.applytrack.letters.application.LetterSummary;
import com.applytrack.letters.application.StoredLetter;
import com.applytrack.letters.application.StoredLetterInput;
import com.applytrack.letters.domain.LetterLimits;
import com.applytrack.preparationsources.application.SelectedSourceQuery;
import com.applytrack.preparationsources.application.SourceView;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

@Component
public class JdbcLetterStore implements LetterStore {
    private final JdbcTemplate jdbc;
    private final SelectedSourceQuery sources;
    private final TransactionTemplate write;

    public JdbcLetterStore(JdbcTemplate jdbc, PlatformTransactionManager manager, SelectedSourceQuery sources) {
        this.jdbc = jdbc;
        this.sources = sources;
        this.write = new TransactionTemplate(manager);
        this.write.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.write.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public LetterPage<LetterSummary> list(UUID owner, UUID applicationId, int page, int size) {
        requireVisibleApplication(owner, applicationId);
        Long total = jdbc.queryForObject(
                "select count(*) from letter_version where application_id=? and owner_id=?",
                Long.class,
                applicationId,
                owner
        );
        long totalElements = total == null ? 0 : total;
        List<LetterSummary> items = jdbc.query("""
                select v.id, v.application_id, v.origin, v.status, v.revision, v.preparation_revision,
                       v.created_at, v.updated_at,
                       (select count(*) from letter_answer a where a.letter_version_id = v.id) as question_count,
                       (select count(*) from letter_input i where i.letter_version_id = v.id) as input_count
                from letter_version v
                where v.application_id = ? and v.owner_id = ?
                order by v.created_at desc, v.id
                limit ? offset ?
                """, this::mapSummary, applicationId, owner, size, (long) page * size);
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / size);
        return new LetterPage<>(items, page, size, totalElements, totalPages);
    }

    public StoredLetter get(UUID owner, UUID applicationId, UUID letterId) {
        requireVisibleApplication(owner, applicationId);
        return findOwnedLetter(owner, applicationId, letterId)
                .orElseThrow(LetterFailure.MissingLetter::new);
    }

    public StoredLetter create(
            UUID owner,
            UUID applicationId,
            UUID requestId,
            long preparationRevision,
            OffsetDateTime now
    ) {
        try {
            return write.execute(tx -> createLocked(owner, applicationId, requestId, preparationRevision, now));
        } catch (DataIntegrityViolationException error) {
            requireVisibleApplication(owner, applicationId);
            var replay = findByRequest(applicationId, requestId);
            if (replay.isPresent()) {
                return replayExisting(owner, applicationId, replay.get(), preparationRevision);
            }
            throw error;
        }
    }

    public StoredLetter saveAnswers(
            UUID owner,
            UUID applicationId,
            UUID letterId,
            long revision,
            Map<UUID, String> answers,
            OffsetDateTime now
    ) {
        return write.execute(tx -> saveAnswersLocked(owner, applicationId, letterId, revision, answers, now));
    }

    private StoredLetter createLocked(
            UUID owner,
            UUID applicationId,
            UUID requestId,
            long preparationRevision,
            OffsetDateTime now
    ) {
        ApplicationLock application = lockVisibleApplication(owner, applicationId);
        var existing = findByRequest(applicationId, requestId);
        if (existing.isPresent()) {
            return replayExisting(owner, applicationId, existing.get(), preparationRevision);
        }
        requirePreparing(application);
        requirePreparationRevision(application, preparationRevision);
        List<ActiveQuestion> questions = loadActiveQuestions(owner, applicationId);
        requireConfirmedQuestions(questions);
        List<SourceView> selected = Objects.requireNonNull(sources.selected(owner, applicationId),
                "Selected source query must return a collection");
        UUID letterId = UUID.randomUUID();
        jdbc.update("""
                insert into letter_version(
                    id, application_id, owner_id, request_id, preparation_revision, origin, status, revision,
                    company_name, posting_title, source_url, job_description, qualifications, created_at, updated_at)
                values (?, ?, ?, ?, ?, 'MANUAL', 'DRAFT', 0, ?, ?, ?, ?, ?, ?, ?)
                """,
                letterId,
                applicationId,
                owner,
                requestId,
                preparationRevision,
                application.companyName(),
                application.postingTitle(),
                application.sourceUrl(),
                application.jobDescription(),
                application.qualifications(),
                now,
                now
        );
        for (SourceView source : selected) {
            jdbc.update("""
                    insert into letter_input(
                        letter_version_id, owner_id, kind, document_id, document_version_id, document_title)
                    values (?, ?, ?, ?, ?, ?)
                    """,
                    letterId,
                    owner,
                    source.kind(),
                    source.documentId(),
                    source.documentVersionId(),
                    source.documentTitle()
            );
        }
        for (ActiveQuestion question : questions) {
            jdbc.update("""
                    insert into letter_answer(
                        letter_version_id, application_id, owner_id, question_id, position, prompt,
                        limit_value, limit_unit, space_policy, text)
                    values (?, ?, ?, ?, ?, ?, ?, ?, ?, '')
                    """,
                    letterId,
                    applicationId,
                    owner,
                    question.id(),
                    question.position(),
                    question.prompt(),
                    question.limitValue(),
                    question.limitUnit(),
                    question.spacePolicy()
            );
        }
        return loadLetter(owner, applicationId, letterId);
    }

    private StoredLetter saveAnswersLocked(
            UUID owner,
            UUID applicationId,
            UUID letterId,
            long revision,
            Map<UUID, String> answers,
            OffsetDateTime now
    ) {
        ApplicationLock application = lockVisibleApplication(owner, applicationId);
        LetterLock letter = lockOwnedLetter(owner, applicationId, letterId);
        List<LetterAnswerView> current = loadAnswers(letterId);
        requireExactQuestionSet(current, answers.keySet());
        if (sameAnswers(current, answers)) {
            return loadLetter(owner, applicationId, letterId);
        }
        requirePreparing(application);
        if (!"DRAFT".equals(letter.status())) {
            throw new LetterFailure.Closed();
        }
        if (letter.revision() != revision) {
            throw new LetterFailure.RevisionConflict();
        }
        for (Map.Entry<UUID, String> answer : answers.entrySet()) {
            jdbc.update("""
                    update letter_answer
                    set text = ?
                    where letter_version_id = ? and question_id = ? and application_id = ? and owner_id = ?
                    """, answer.getValue(), letterId, answer.getKey(), applicationId, owner);
        }
        int updated = jdbc.update("""
                update letter_version
                set revision = revision + 1, updated_at = ?
                where id = ? and application_id = ? and owner_id = ? and revision = ?
                """, now, letterId, applicationId, owner, revision);
        if (updated != 1) {
            throw new LetterFailure.RevisionConflict();
        }
        return loadLetter(owner, applicationId, letterId);
    }

    private StoredLetter replayExisting(
            UUID owner,
            UUID applicationId,
            RequestReplay existing,
            long preparationRevision
    ) {
        if (existing.preparationRevision() != preparationRevision) {
            throw new LetterFailure.RequestConflict();
        }
        return loadLetter(owner, applicationId, existing.id());
    }

    private void requireExactQuestionSet(List<LetterAnswerView> current, Set<UUID> incoming) {
        Set<UUID> expected = new HashSet<>();
        for (LetterAnswerView answer : current) {
            expected.add(answer.questionId());
        }
        if (!expected.equals(incoming)) {
            throw new LetterFailure.Invalid();
        }
    }

    private boolean sameAnswers(List<LetterAnswerView> current, Map<UUID, String> incoming) {
        if (current.size() != incoming.size()) {
            return false;
        }
        for (LetterAnswerView answer : current) {
            if (!Objects.equals(answer.text(), incoming.get(answer.questionId()))) {
                return false;
            }
        }
        return true;
    }

    private void requireConfirmedQuestions(List<ActiveQuestion> questions) {
        if (questions.size() < LetterLimits.MIN_QUESTIONS || questions.size() > LetterLimits.MAX_QUESTIONS) {
            throw new LetterFailure.QuestionsNotConfirmed();
        }
        for (ActiveQuestion question : questions) {
            if (!question.confirmed()) {
                throw new LetterFailure.QuestionsNotConfirmed();
            }
        }
    }

    private StoredLetter loadLetter(UUID owner, UUID applicationId, UUID letterId) {
        return findOwnedLetter(owner, applicationId, letterId)
                .orElseThrow(LetterFailure.MissingLetter::new);
    }

    private Optional<StoredLetter> findOwnedLetter(UUID owner, UUID applicationId, UUID letterId) {
        var rows = jdbc.query("""
                select id, application_id, owner_id, origin, status, revision, preparation_revision,
                       company_name, posting_title, source_url, job_description, qualifications,
                       created_at, updated_at
                from letter_version
                where id = ? and application_id = ? and owner_id = ?
                """, this::mapLetterHeader, letterId, applicationId, owner);
        if (rows.isEmpty()) {
            return Optional.empty();
        }
        LetterHeader header = rows.getFirst();
        return Optional.of(new StoredLetter(
                header.id(),
                header.applicationId(),
                header.ownerId(),
                header.origin(),
                header.status(),
                header.revision(),
                header.preparationRevision(),
                header.posting(),
                loadInputs(letterId, owner),
                loadAnswers(letterId),
                header.createdAt(),
                header.updatedAt()
        ));
    }

    private Optional<RequestReplay> findByRequest(UUID applicationId, UUID requestId) {
        var rows = jdbc.query("""
                select id, preparation_revision
                from letter_version
                where application_id = ? and request_id = ?
                """, (row, index) -> new RequestReplay(
                row.getObject("id", UUID.class),
                row.getLong("preparation_revision")
        ), applicationId, requestId);
        return rows.stream().findFirst();
    }

    private List<StoredLetterInput> loadInputs(UUID letterId, UUID owner) {
        return jdbc.query("""
                select i.kind, i.document_id, i.document_version_id, v.version_no, i.document_title, v.file_asset_id
                from letter_input i
                join document_version v
                  on v.id = i.document_version_id and v.document_id = i.document_id and v.owner_id = i.owner_id
                where i.letter_version_id = ? and i.owner_id = ?
                order by i.kind
                """, (row, index) -> new StoredLetterInput(
                row.getString("kind"),
                row.getObject("document_id", UUID.class),
                row.getObject("document_version_id", UUID.class),
                row.getInt("version_no"),
                row.getString("document_title"),
                row.getObject("file_asset_id", UUID.class)
        ), letterId, owner);
    }

    private List<LetterAnswerView> loadAnswers(UUID letterId) {
        return jdbc.query("""
                select question_id, position, prompt, limit_value, limit_unit, space_policy, text
                from letter_answer
                where letter_version_id = ?
                order by position, question_id
                """, (row, index) -> new LetterAnswerView(
                row.getObject("question_id", UUID.class),
                row.getInt("position"),
                row.getString("prompt"),
                row.getObject("limit_value", Integer.class),
                row.getString("limit_unit"),
                row.getString("space_policy"),
                row.getString("text")
        ), letterId);
    }

    private List<ActiveQuestion> loadActiveQuestions(UUID owner, UUID applicationId) {
        return jdbc.query("""
                select id, position, prompt, limit_value, limit_unit, space_policy, confirmed
                from question
                where application_id = ? and owner_id = ? and removed_at is null
                order by position, id
                """, (row, index) -> new ActiveQuestion(
                row.getObject("id", UUID.class),
                row.getInt("position"),
                row.getString("prompt"),
                row.getObject("limit_value", Integer.class),
                row.getString("limit_unit"),
                row.getString("space_policy"),
                row.getBoolean("confirmed")
        ), applicationId, owner);
    }

    private void requireVisibleApplication(UUID owner, UUID applicationId) {
        if (findVisibleApplication(owner, applicationId).isEmpty()) {
            throw new LetterFailure.MissingApplication();
        }
    }

    private Optional<ApplicationLock> findVisibleApplication(UUID owner, UUID applicationId) {
        var rows = jdbc.query("""
                select id, submission_status, preparation_revision, company_name, posting_title,
                       source_url, job_description, qualifications
                from job_application
                where id = ? and owner_id = ? and trashed_at is null
                """, this::mapApplication, applicationId, owner);
        return rows.stream().findFirst();
    }

    private ApplicationLock lockVisibleApplication(UUID owner, UUID applicationId) {
        var rows = jdbc.query("""
                select id, submission_status, preparation_revision, company_name, posting_title,
                       source_url, job_description, qualifications
                from job_application
                where id = ? and owner_id = ? and trashed_at is null
                for update
                """, this::mapApplication, applicationId, owner);
        if (rows.isEmpty()) {
            throw new LetterFailure.MissingApplication();
        }
        return rows.getFirst();
    }

    private LetterLock lockOwnedLetter(UUID owner, UUID applicationId, UUID letterId) {
        var rows = jdbc.query("""
                select id, status, revision
                from letter_version
                where id = ? and application_id = ? and owner_id = ?
                for update
                """, (row, index) -> new LetterLock(
                row.getObject("id", UUID.class),
                row.getString("status"),
                row.getLong("revision")
        ), letterId, applicationId, owner);
        if (rows.isEmpty()) {
            throw new LetterFailure.MissingLetter();
        }
        return rows.getFirst();
    }

    private static void requirePreparing(ApplicationLock application) {
        if (!"PREPARING".equals(application.submissionStatus())) {
            throw new LetterFailure.Closed();
        }
    }

    private static void requirePreparationRevision(ApplicationLock application, long expected) {
        if (application.preparationRevision() != expected) {
            throw new LetterFailure.RevisionConflict();
        }
    }

    private ApplicationLock mapApplication(ResultSet row, int index) throws SQLException {
        return new ApplicationLock(
                row.getObject("id", UUID.class),
                row.getString("submission_status"),
                row.getLong("preparation_revision"),
                row.getString("company_name"),
                row.getString("posting_title"),
                row.getString("source_url"),
                row.getString("job_description"),
                row.getString("qualifications")
        );
    }

    private LetterHeader mapLetterHeader(ResultSet row, int index) throws SQLException {
        return new LetterHeader(
                row.getObject("id", UUID.class),
                row.getObject("application_id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getString("origin"),
                row.getString("status"),
                row.getLong("revision"),
                row.getLong("preparation_revision"),
                new LetterPostingView(
                        row.getString("company_name"),
                        row.getString("posting_title"),
                        row.getString("source_url"),
                        row.getString("job_description"),
                        row.getString("qualifications")
                ),
                row.getObject("created_at", OffsetDateTime.class),
                row.getObject("updated_at", OffsetDateTime.class)
        );
    }

    private LetterSummary mapSummary(ResultSet row, int index) throws SQLException {
        return new LetterSummary(
                row.getObject("id", UUID.class),
                row.getObject("application_id", UUID.class),
                row.getString("origin"),
                row.getString("status"),
                row.getLong("revision"),
                row.getLong("preparation_revision"),
                row.getInt("question_count"),
                row.getInt("input_count"),
                row.getObject("created_at", OffsetDateTime.class),
                row.getObject("updated_at", OffsetDateTime.class)
        );
    }

    private record ApplicationLock(
            UUID id,
            String submissionStatus,
            long preparationRevision,
            String companyName,
            String postingTitle,
            String sourceUrl,
            String jobDescription,
            String qualifications
    ) {
    }

    private record LetterLock(UUID id, String status, long revision) {
    }

    private record RequestReplay(UUID id, long preparationRevision) {
    }

    private record ActiveQuestion(
            UUID id,
            int position,
            String prompt,
            Integer limitValue,
            String limitUnit,
            String spacePolicy,
            boolean confirmed
    ) {
    }

    private record LetterHeader(
            UUID id,
            UUID applicationId,
            UUID ownerId,
            String origin,
            String status,
            long revision,
            long preparationRevision,
            LetterPostingView posting,
            OffsetDateTime createdAt,
            OffsetDateTime updatedAt
    ) {
    }
}
