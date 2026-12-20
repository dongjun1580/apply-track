package com.applytrack.applications.adapter.persistence;

import com.applytrack.applications.application.ApplicationFailure;
import com.applytrack.applications.application.ApplicationInput;
import com.applytrack.applications.application.ApplicationListQuery;
import com.applytrack.applications.application.ApplicationStore;
import com.applytrack.applications.application.ApplicationSummary;
import com.applytrack.applications.application.ApplicationView;
import com.applytrack.applications.application.SubmittedPosting;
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
