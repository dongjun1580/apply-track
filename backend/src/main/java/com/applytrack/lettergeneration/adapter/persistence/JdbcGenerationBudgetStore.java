package com.applytrack.lettergeneration.adapter.persistence;

import com.applytrack.lettergeneration.application.GenerationBillingPolicy;
import com.applytrack.lettergeneration.application.GenerationBudgetFailure;
import com.applytrack.lettergeneration.application.GenerationBudgetReservation;
import com.applytrack.lettergeneration.application.GenerationBudgetStatus;
import com.applytrack.lettergeneration.application.GenerationBudgetStore;
import com.applytrack.lettergeneration.application.GenerationUsage;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Objects;
import java.util.UUID;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

@Component
public class JdbcGenerationBudgetStore implements GenerationBudgetStore {
    private final JdbcTemplate jdbc;
    private final TransactionTemplate write;

    public JdbcGenerationBudgetStore(JdbcTemplate jdbc, PlatformTransactionManager manager) {
        this.jdbc = jdbc;
        this.write = new TransactionTemplate(manager);
        this.write.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.write.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public GenerationBudgetStatus status(GenerationBillingPolicy policy, LocalDate periodStart) {
        Objects.requireNonNull(policy, "policy");
        Objects.requireNonNull(periodStart, "periodStart");
        List<MonthRow> rows = jdbc.query(
                "select spent_micros, reserved_micros, blocked from generation_budget_month where period_start = ?",
                (row, index) -> new MonthRow(
                        row.getLong("spent_micros"),
                        row.getLong("reserved_micros"),
                        row.getBoolean("blocked")
                ),
                periodStart
        );
        if (rows.isEmpty()) {
            return new GenerationBudgetStatus(periodStart, 0, 0, policy.monthlyLimitMicros());
        }
        MonthRow month = rows.getFirst();
        return new GenerationBudgetStatus(
                periodStart,
                month.spentMicros(),
                month.reservedMicros(),
                remaining(policy, month), month.blocked()
        );
    }

    public GenerationBudgetReservation reserve(
            UUID jobId,
            UUID applicationId,
            GenerationBillingPolicy policy,
            long inputTokensUpperBound,
            LocalDate periodStart,
            OffsetDateTime now
    ) {
        try {
            GenerationBudgetReservation reserved = write.execute(tx -> reserveLocked(
                    jobId, applicationId, policy, inputTokensUpperBound, periodStart, now
            ));
            if (reserved == null) {
                throw new GenerationBudgetFailure.Unavailable();
            }
            return reserved;
        } catch (DataIntegrityViolationException conflict) {
            throw new GenerationBudgetFailure.AlreadyReserved();
        }
    }

    public void settle(GenerationBudgetReservation reservation, GenerationUsage usage, OffsetDateTime now) {
        write.executeWithoutResult(tx -> settleLocked(reservation, usage, now));
    }

    public void hold(GenerationBudgetReservation reservation, OffsetDateTime now) {
        write.executeWithoutResult(tx -> holdLocked(reservation, now));
    }

    private GenerationBudgetReservation reserveLocked(
            UUID jobId,
            UUID applicationId,
            GenerationBillingPolicy policy,
            long inputTokensUpperBound,
            LocalDate periodStart,
            OffsetDateTime now
    ) {
        JobBudgetTarget job = loadJob(jobId);
        if (job == null
                || !applicationId.equals(job.applicationId())
                || !"DISPATCHED".equals(job.status())
                || !policy.version().equals(job.policyVersion())
                || !policy.providerName().equals(job.providerName())
                || !policy.modelName().equals(job.modelName())) {
            throw new GenerationBudgetFailure.Unavailable();
        }
        if (existingReservation(jobId) != null) {
            throw new GenerationBudgetFailure.AlreadyReserved();
        }
        long reservedMicros = policy.reservationMicros(inputTokensUpperBound);
        if (reservedMicros <= 0) {
            throw new GenerationBudgetFailure.LimitExceeded();
        }
        MonthRow month = lockMonth(periodStart, now);
        if (month.blocked() || wouldExceed(policy, month, reservedMicros)) {
            throw new GenerationBudgetFailure.Exhausted();
        }
        UUID reservationId = UUID.randomUUID();
        jdbc.update("""
                insert into generation_budget_reservation(
                    id, job_id, application_id, owner_id, period_start, policy_version, provider_name, model_name,
                    currency, monthly_limit_micros, per_call_limit_micros, input_rate_micros_per_million,
                    output_rate_micros_per_million, input_tokens_upper_bound, max_output_tokens, reserved_micros,
                    status, created_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'RESERVED', ?)
                """,
                reservationId,
                jobId,
                applicationId,
                job.ownerId(),
                periodStart,
                policy.version(),
                policy.providerName(),
                policy.modelName(),
                policy.currency(),
                policy.monthlyLimitMicros(),
                policy.perCallLimitMicros(),
                policy.inputRateMicrosPerMillion(),
                policy.outputRateMicrosPerMillion(),
                inputTokensUpperBound,
                policy.maxOutputTokens(),
                reservedMicros,
                now
        );
        jdbc.update("""
                update generation_budget_month
                   set reserved_micros = reserved_micros + ?,
                       updated_at = ?
                 where period_start = ?
                """,
                reservedMicros,
                now,
                periodStart
        );
        return new GenerationBudgetReservation(reservationId, jobId, reservedMicros);
    }

    private void settleLocked(GenerationBudgetReservation reservation, GenerationUsage usage, OffsetDateTime now) {
        ReservationRow stored = lockReservation(reservation);
        if ("SETTLED".equals(stored.status())) {
            return;
        }
        GenerationBillingPolicy snapshot = stored.policy();
        long settledMicros = snapshot.costMicros(usage.inputTokens(), usage.outputTokens());
        MonthRow month = lockMonth(stored.periodStart(), now);
        long nextReserved = month.reservedMicros() - stored.reservedMicros();
        if (nextReserved < 0) {
            throw new GenerationBudgetFailure.Unavailable();
        }
        long nextSpent = Math.addExact(month.spentMicros(), settledMicros);
        boolean blocked = month.blocked() || settledMicros > stored.reservedMicros();
        jdbc.update("""
                update generation_budget_reservation
                   set status = 'SETTLED',
                       input_tokens = ?,
                       output_tokens = ?,
                       settled_micros = ?,
                       settled_at = ?
                 where id = ?
                   and job_id = ?
                   and status in ('RESERVED', 'HELD')
                """,
                usage.inputTokens(),
                usage.outputTokens(),
                settledMicros,
                now,
                reservation.id(),
                reservation.jobId()
        );
        jdbc.update("""
                update generation_budget_month
                   set reserved_micros = ?,
                       spent_micros = ?,
                       blocked = ?,
                       updated_at = ?
                 where period_start = ?
                """,
                nextReserved,
                nextSpent,
                blocked,
                now,
                stored.periodStart()
        );
    }

    private void holdLocked(GenerationBudgetReservation reservation, OffsetDateTime now) {
        ReservationRow stored = lockReservation(reservation);
        if ("HELD".equals(stored.status()) || "SETTLED".equals(stored.status())) {
            return;
        }
        jdbc.update("""
                update generation_budget_reservation
                   set status = 'HELD',
                       held_at = ?
                 where id = ?
                   and job_id = ?
                   and status = 'RESERVED'
                """,
                now,
                reservation.id(),
                reservation.jobId()
        );
    }

    private MonthRow lockMonth(LocalDate periodStart, OffsetDateTime now) {
        jdbc.update("""
                insert into generation_budget_month(period_start, spent_micros, reserved_micros, blocked, updated_at)
                values (?, 0, 0, false, ?)
                on conflict (period_start) do nothing
                """,
                periodStart,
                now
        );
        List<MonthRow> rows = jdbc.query(
                "select spent_micros, reserved_micros, blocked from generation_budget_month where period_start = ? for update",
                (row, index) -> new MonthRow(
                        row.getLong("spent_micros"),
                        row.getLong("reserved_micros"),
                        row.getBoolean("blocked")
                ),
                periodStart
        );
        if (rows.isEmpty()) {
            throw new GenerationBudgetFailure.Unavailable();
        }
        return rows.getFirst();
    }

    private ReservationRow lockReservation(GenerationBudgetReservation reservation) {
        List<ReservationRow> rows = jdbc.query("""
                select id, job_id, period_start, status, reserved_micros, policy_version, provider_name, model_name,
                       currency, monthly_limit_micros, per_call_limit_micros, input_rate_micros_per_million,
                       output_rate_micros_per_million, max_output_tokens
                  from generation_budget_reservation
                 where id = ?
                   and job_id = ?
                 for update
                """,
                (row, index) -> new ReservationRow(
                        row.getObject("id", UUID.class),
                        row.getObject("job_id", UUID.class),
                        row.getObject("period_start", LocalDate.class),
                        row.getString("status"),
                        row.getLong("reserved_micros"),
                        new GenerationBillingPolicy(
                                row.getString("policy_version"),
                                row.getString("provider_name"),
                                row.getString("model_name"),
                                row.getString("currency"),
                                row.getLong("monthly_limit_micros"),
                                row.getLong("per_call_limit_micros"),
                                row.getLong("input_rate_micros_per_million"),
                                row.getLong("output_rate_micros_per_million"),
                                row.getInt("max_output_tokens"),
                                false,
                                false,
                                "snapshot",
                                "snapshot"
                        )
                ),
                reservation.id(),
                reservation.jobId()
        );
        if (rows.isEmpty()) {
            throw new GenerationBudgetFailure.Unavailable();
        }
        return rows.getFirst();
    }

    private JobBudgetTarget loadJob(UUID jobId) {
        List<JobBudgetTarget> rows = jdbc.query("""
                select application_id, owner_id, status, policy_version, provider_name, model_name
                  from letter_generation_job
                 where id = ?
                 for update
                """,
                (row, index) -> new JobBudgetTarget(
                        row.getObject("application_id", UUID.class),
                        row.getObject("owner_id", UUID.class),
                        row.getString("status"),
                        row.getString("policy_version"),
                        row.getString("provider_name"),
                        row.getString("model_name")
                ),
                jobId
        );
        return rows.isEmpty() ? null : rows.getFirst();
    }

    private UUID existingReservation(UUID jobId) {
        List<UUID> rows = jdbc.query(
                "select id from generation_budget_reservation where job_id = ?",
                (row, index) -> row.getObject("id", UUID.class),
                jobId
        );
        return rows.isEmpty() ? null : rows.getFirst();
    }

    private static boolean wouldExceed(GenerationBillingPolicy policy, MonthRow month, long reservedMicros) {
        try {
            long total = Math.addExact(Math.addExact(month.spentMicros(), month.reservedMicros()), reservedMicros);
            return total > policy.monthlyLimitMicros();
        } catch (ArithmeticException overflow) {
            return true;
        }
    }

    private static long remaining(GenerationBillingPolicy policy, MonthRow month) {
        if (month.blocked()) {
            return 0;
        }
        try {
            long used = Math.addExact(month.spentMicros(), month.reservedMicros());
            return Math.max(0, policy.monthlyLimitMicros() - used);
        } catch (ArithmeticException overflow) {
            return 0;
        }
    }

    private record MonthRow(long spentMicros, long reservedMicros, boolean blocked) {
    }

    private record JobBudgetTarget(
            UUID applicationId,
            UUID ownerId,
            String status,
            String policyVersion,
            String providerName,
            String modelName
    ) {
    }

    private record ReservationRow(
            UUID id,
            UUID jobId,
            LocalDate periodStart,
            String status,
            long reservedMicros,
            GenerationBillingPolicy policy
    ) {
    }
}
