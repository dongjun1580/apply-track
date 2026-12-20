package com.applytrack.applications.adapter.persistence;

import com.applytrack.applications.application.ApplicationEditInput;
import com.applytrack.applications.application.ApplicationFailure;
import com.applytrack.applications.application.ApplicationInput;
import com.applytrack.applications.application.ApplicationListQuery;
import com.applytrack.applications.application.ApplicationStore;
import com.applytrack.applications.application.ApplicationSummary;
import com.applytrack.applications.application.ApplicationTrashQuery;
import com.applytrack.applications.application.ApplicationView;
import com.applytrack.applications.application.SubmittedPosting;
import com.applytrack.applications.application.TrashedApplicationSummary;
import com.applytrack.applications.domain.Deadline;
import com.applytrack.applications.domain.JobApplication;
import jakarta.persistence.OptimisticLockException;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

@Component
public class JpaApplicationStore implements ApplicationStore {
    private final ApplicationRepository repository;
    private final NamedParameterJdbcTemplate jdbc;
    private final TransactionTemplate insert;
    private final TransactionTemplate confirm;
    private final TransactionTemplate write;

    public JpaApplicationStore(
            ApplicationRepository repository,
            NamedParameterJdbcTemplate jdbc,
            PlatformTransactionManager manager
    ) {
        this.repository = repository;
        this.jdbc = jdbc;
        insert = new TransactionTemplate(manager);
        insert.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        confirm = new TransactionTemplate(manager);
        confirm.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        write = new TransactionTemplate(manager);
        write.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public ApplicationView save(UUID owner, ApplicationInput input) {
        var existing = repository.findByOwnerIdAndRequestId(owner, input.requestId());
        if (existing.isPresent()) {
            return replay(existing.get(), input);
        }
        try {
            return insert.execute(tx -> view(repository.saveAndFlush(new ApplicationEntity(owner, input))));
        } catch (DataIntegrityViolationException error) {
            var winner = repository.findByOwnerIdAndRequestId(owner, input.requestId());
            if (winner.isEmpty()) {
                throw error;
            }
            return replay(winner.get(), input);
        }
    }

    private ApplicationView replay(ApplicationEntity entity, ApplicationInput input) {
        if (!input.fingerprint().equals(entity.registrationFingerprint)) {
            throw new ApplicationFailure.Conflict();
        }
        if (entity.trashedAt != null) {
            throw new ApplicationFailure.Missing();
        }
        return view(entity);
    }

    public ApplicationView detail(UUID owner, UUID id) {
        return view(ownedActive(owner, id));
    }

    public Results list(UUID owner, int page, int size, String status) {
        if (page < 0 || size < 1 || size > 100 || status != null && !Set.of("PREPARING", "SUBMITTED").contains(status)) {
            throw new IllegalArgumentException("Invalid page or status");
        }
        var query = new ApplicationListQuery(page, size, status == null ? "ALL" : status, "NEWEST", "ALL");
        return list(owner, query, Instant.EPOCH, LocalDate.EPOCH);
    }

    public Results list(UUID owner, ApplicationListQuery query, Instant now, LocalDate todayKst) {
        if (query == null || now == null || todayKst == null) {
            throw new IllegalArgumentException("Invalid list query");
        }
        var params = ApplicationListSql.params(owner, query, now, todayKst);
        Long total = jdbc.queryForObject(ApplicationListSql.countSql(query), params, Long.class);
        long totalElements = total == null ? 0 : total;
        var items = jdbc.query(ApplicationListSql.pageSql(query), params, JpaApplicationStore::summaryRow);
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / query.size());
        return new Results(items, query.page(), query.size(), totalElements, totalPages);
    }

    public ApplicationView confirmSubmission(UUID owner, UUID id, LocalDate submittedOn, long revision) {
        try {
            return confirm.execute(tx -> applyConfirmation(owner, id, submittedOn, revision));
        } catch (RuntimeException error) {
            if (!isLockingFailure(error)) {
                throw error;
            }
            return recoverAfterLockingFailure(owner, id, submittedOn);
        }
    }

    public ApplicationView edit(UUID owner, UUID id, ApplicationEditInput input, Instant now) {
        try {
            return write.execute(tx -> applyEdit(owner, id, input, now));
        } catch (RuntimeException error) {
            if (!isLockingFailure(error)) {
                throw error;
            }
            return recoverEdit(owner, id, input);
        }
    }

    public void trash(UUID owner, UUID id, long revision, Instant now) {
        try {
            write.execute(tx -> {
                applyTrash(owner, id, revision, now);
                return null;
            });
        } catch (RuntimeException error) {
            if (!isLockingFailure(error)) {
                throw error;
            }
            recoverTrash(owner, id);
        }
    }

    public ApplicationView restore(UUID owner, UUID id, long revision, Instant now) {
        try {
            return write.execute(tx -> applyRestore(owner, id, revision, now));
        } catch (RuntimeException error) {
            if (!isLockingFailure(error)) {
                throw error;
            }
            return recoverRestore(owner, id);
        }
    }

    public TrashResults listTrash(UUID owner, ApplicationTrashQuery query) {
        if (query == null) {
            throw new IllegalArgumentException("Invalid trash query");
        }
        var params = new org.springframework.jdbc.core.namedparam.MapSqlParameterSource()
                .addValue("owner", owner)
                .addValue("size", query.size())
                .addValue("offset", (long) query.page() * query.size());
        Long total = jdbc.queryForObject(ApplicationTrashSql.countSql(), params, Long.class);
        long totalElements = total == null ? 0 : total;
        var items = jdbc.query(ApplicationTrashSql.pageSql(), params, JpaApplicationStore::trashSummaryRow);
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / query.size());
        return new TrashResults(items, query.page(), query.size(), totalElements, totalPages);
    }

    private ApplicationView applyEdit(UUID owner, UUID id, ApplicationEditInput input, Instant now) {
        var entity = ownedForUpdate(owner, id);
        var application = restore(entity);
        if (application.isTrashed()) {
            throw new ApplicationFailure.Missing();
        }
        if (sameContent(entity, input)) {
            return view(entity);
        }
        if (revision(entity) != input.revision()) {
            throw new ApplicationFailure.RevisionConflict();
        }
        application.replaceCurrentPosting(input.companyName(), input.postingTitle(), input.deadline());
        entity.companyName = application.companyName();
        entity.postingTitle = application.postingTitle();
        entity.sourceUrl = input.sourceUrl();
        entity.jobDescription = input.jobDescription();
        entity.qualifications = input.qualifications();
        entity.memo = input.memo();
        entity.deadlineKind = application.deadline().kind().name();
        entity.deadlineDate = application.deadline().date();
        entity.deadlineClosesAt = application.deadline().closesAt();
        entity.updatedAt = timestamp(now);
        return view(repository.saveAndFlush(entity));
    }

    private ApplicationView recoverEdit(UUID owner, UUID id, ApplicationEditInput input) {
        var entity = ownedIncludingTrash(owner, id);
        if (entity.trashedAt != null) {
            throw new ApplicationFailure.Missing();
        }
        if (sameContent(entity, input)) {
            return view(entity);
        }
        throw new ApplicationFailure.RevisionConflict();
    }

    private void applyTrash(UUID owner, UUID id, long revision, Instant now) {
        var entity = ownedForUpdate(owner, id);
        var application = restore(entity);
        if (application.isTrashed()) {
            return;
        }
        if (revision(entity) != revision) {
            throw new ApplicationFailure.RevisionConflict();
        }
        application.moveToTrash(now);
        entity.trashedAt = timestamp(now);
        entity.updatedAt = timestamp(now);
        repository.saveAndFlush(entity);
    }

    private void recoverTrash(UUID owner, UUID id) {
        var entity = ownedIncludingTrash(owner, id);
        if (entity.trashedAt != null) {
            return;
        }
        throw new ApplicationFailure.RevisionConflict();
    }

    private ApplicationView applyRestore(UUID owner, UUID id, long revision, Instant now) {
        var entity = ownedForUpdate(owner, id);
        var application = restore(entity);
        if (!application.isTrashed()) {
            return view(entity);
        }
        if (revision(entity) != revision) {
            throw new ApplicationFailure.RevisionConflict();
        }
        application.restoreFromTrash();
        entity.trashedAt = null;
        entity.updatedAt = timestamp(now);
        return view(repository.saveAndFlush(entity));
    }

    private ApplicationView recoverRestore(UUID owner, UUID id) {
        var entity = ownedIncludingTrash(owner, id);
        if (entity.trashedAt == null) {
            return view(entity);
        }
        throw new ApplicationFailure.RevisionConflict();
    }

    private ApplicationView applyConfirmation(UUID owner, UUID id, LocalDate submittedOn, long revision) {
        var entity = ownedActive(owner, id);
        var application = restore(entity);
        if (application.submissionStatus() == JobApplication.SubmissionStatus.SUBMITTED) {
            return replayConfirmed(application, entity, submittedOn);
        }
        if (revision(entity) != revision) {
            throw new ApplicationFailure.RevisionConflict();
        }
        application.confirmSubmission(submittedOn);
        copySnapshot(entity);
        entity.submissionStatus = application.submissionStatus().name();
        entity.submittedOn = application.submittedOn();
        entity.updatedAt = nowMicros();
        return view(repository.saveAndFlush(entity));
    }

    private ApplicationView replayConfirmed(JobApplication application, ApplicationEntity entity, LocalDate submittedOn) {
        try {
            application.confirmSubmission(submittedOn);
        } catch (IllegalStateException error) {
            throw new ApplicationFailure.SubmissionConflict();
        }
        return view(entity);
    }

    private ApplicationView recoverAfterLockingFailure(UUID owner, UUID id, LocalDate submittedOn) {
        var entity = ownedActive(owner, id);
        if ("SUBMITTED".equals(entity.submissionStatus) && submittedOn.equals(entity.submittedOn)) {
            return view(entity);
        }
        if ("SUBMITTED".equals(entity.submissionStatus)) {
            throw new ApplicationFailure.SubmissionConflict();
        }
        throw new ApplicationFailure.RevisionConflict();
    }

    private ApplicationEntity ownedActive(UUID owner, UUID id) {
        return repository.findByIdAndOwnerIdAndTrashedAtIsNull(id, owner)
                .orElseThrow(ApplicationFailure.Missing::new);
    }

    private ApplicationEntity ownedIncludingTrash(UUID owner, UUID id) {
        return repository.findByIdAndOwnerId(id, owner)
                .orElseThrow(ApplicationFailure.Missing::new);
    }

    private ApplicationEntity ownedForUpdate(UUID owner, UUID id) {
        return repository.lockOwned(id, owner)
                .orElseThrow(ApplicationFailure.Missing::new);
    }

    private static boolean sameContent(ApplicationEntity entity, ApplicationEditInput input) {
        return entity.companyName.equals(input.companyName())
                && entity.postingTitle.equals(input.postingTitle())
                && Objects.equals(entity.sourceUrl, input.sourceUrl())
                && Objects.equals(entity.jobDescription, input.jobDescription())
                && Objects.equals(entity.qualifications, input.qualifications())
                && Objects.equals(entity.memo, input.memo())
                && sameDeadline(entity, input.deadline());
    }

    private static boolean sameDeadline(ApplicationEntity entity, Deadline deadline) {
        if (!entity.deadlineKind.equals(deadline.kind().name())
                || !Objects.equals(entity.deadlineDate, deadline.date())) {
            return false;
        }
        if (entity.deadlineClosesAt == null || deadline.closesAt() == null) {
            return entity.deadlineClosesAt == null && deadline.closesAt() == null;
        }
        return entity.deadlineClosesAt.toInstant().equals(deadline.closesAt().toInstant());
    }

    private static OffsetDateTime timestamp(Instant now) {
        return OffsetDateTime.ofInstant(now.truncatedTo(ChronoUnit.MICROS), ZoneOffset.UTC);
    }

    private static JobApplication restore(ApplicationEntity entity) {
        var trashedAt = entity.trashedAt == null ? null : entity.trashedAt.toInstant();
        return JobApplication.restore(
                entity.id,
                entity.ownerId,
                entity.companyName,
                entity.postingTitle,
                deadline(entity),
                JobApplication.SubmissionStatus.valueOf(entity.submissionStatus),
                entity.submittedOn,
                trashedAt
        );
    }

    private static void copySnapshot(ApplicationEntity entity) {
        entity.submittedCompanyName = entity.companyName;
        entity.submittedPostingTitle = entity.postingTitle;
        entity.submittedSourceUrl = entity.sourceUrl;
        entity.submittedJobDescription = entity.jobDescription;
        entity.submittedQualifications = entity.qualifications;
    }

    private static boolean isLockingFailure(Throwable error) {
        while (error != null) {
            if (error instanceof OptimisticLockingFailureException || error instanceof OptimisticLockException) {
                return true;
            }
            String type = error.getClass().getName();
            if (type.contains("OptimisticLock") || type.contains("StaleObjectState") || type.contains("StaleState")) {
                return true;
            }
            error = error.getCause();
        }
        return false;
    }

    private static ApplicationView view(ApplicationEntity entity) {
        return new ApplicationView(
                entity.id,
                entity.companyName,
                entity.postingTitle,
                entity.sourceUrl,
                entity.jobDescription,
                entity.qualifications,
                entity.memo,
                deadline(entity),
                entity.submissionStatus,
                entity.submittedOn,
                snapshot(entity),
                revision(entity),
                entity.createdAt,
                entity.updatedAt
        );
    }

    private static TrashedApplicationSummary trashSummaryRow(ResultSet row, int index) throws SQLException {
        return new TrashedApplicationSummary(
                row.getObject("id", UUID.class),
                row.getString("company_name"),
                row.getString("posting_title"),
                row.getString("submission_status"),
                row.getObject("submitted_on", LocalDate.class),
                row.getLong("revision"),
                row.getObject("trashed_at", OffsetDateTime.class)
        );
    }

    private static ApplicationSummary summaryRow(ResultSet row, int index) throws SQLException {
        return new ApplicationSummary(
                row.getObject("id", UUID.class),
                row.getString("company_name"),
                row.getString("posting_title"),
                new Deadline(
                        Deadline.Kind.valueOf(row.getString("deadline_kind")),
                        row.getObject("deadline_date", LocalDate.class),
                        row.getObject("deadline_closes_at", OffsetDateTime.class)
                ),
                row.getString("submission_status"),
                row.getObject("submitted_on", LocalDate.class),
                row.getLong("revision"),
                row.getObject("created_at", OffsetDateTime.class),
                row.getObject("updated_at", OffsetDateTime.class)
        );
    }

    private static SubmittedPosting snapshot(ApplicationEntity entity) {
        if (entity.submittedCompanyName == null && entity.submittedPostingTitle == null) {
            return null;
        }
        return new SubmittedPosting(
                entity.submittedCompanyName,
                entity.submittedPostingTitle,
                entity.submittedSourceUrl,
                entity.submittedJobDescription,
                entity.submittedQualifications
        );
    }

    private static long revision(ApplicationEntity entity) {
        return entity.revision == null ? 0L : entity.revision;
    }

    private static Deadline deadline(ApplicationEntity entity) {
        return new Deadline(Deadline.Kind.valueOf(entity.deadlineKind), entity.deadlineDate, entity.deadlineClosesAt);
    }

    private static OffsetDateTime nowMicros() {
        return OffsetDateTime.now(ZoneOffset.UTC).truncatedTo(ChronoUnit.MICROS);
    }
}
