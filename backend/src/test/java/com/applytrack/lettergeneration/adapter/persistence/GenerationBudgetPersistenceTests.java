package com.applytrack.lettergeneration.adapter.persistence;

import com.applytrack.auth.application.port.in.LinkExternalIdentity;
import com.applytrack.lettergeneration.application.GenerationBillingPolicy;
import com.applytrack.lettergeneration.application.GenerationBudgetFailure;
import com.applytrack.lettergeneration.application.GenerationBudgetReservation;
import com.applytrack.lettergeneration.application.GenerationBudgetService;
import com.applytrack.lettergeneration.application.GenerationUsage;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataAccessException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest(properties = {
        "applytrack.letter-generation.polling-enabled=false",
        "applytrack.extraction.polling-enabled=false"
})
class GenerationBudgetPersistenceTests {
    private static final String FINGERPRINT = "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    private static final AtomicInteger MONTH_OFFSET = new AtomicInteger();
    private static final long INPUT_BOUND = 10;
    private static final long RESERVED_MICROS = 20;

    @Autowired JdbcGenerationBudgetStore store;
    @Autowired JdbcLetterGenerationStore generationJobs;
    @Autowired JdbcTemplate jdbc;
    @Autowired LinkExternalIdentity identities;

    private final List<UUID> testUsers = new ArrayList<>();
    private final Set<LocalDate> testMonths = new LinkedHashSet<>();

    @AfterEach
    void cleanup() {
        for (UUID owner : testUsers) {
            jdbc.update("delete from generation_budget_reservation where owner_id=?", owner);
            jdbc.update("update letter_generation_job set retry_of=null where owner_id=?", owner);
            jdbc.update("delete from letter_generation_job where owner_id=?", owner);
            jdbc.update("delete from job_application where owner_id=?", owner);
            jdbc.update("delete from external_identity where user_id=?", owner);
            jdbc.update("delete from app_user where id=?", owner);
        }
        for (LocalDate month : testMonths) {
            jdbc.update("delete from generation_budget_month m where period_start=? and not exists (select 1 from generation_budget_reservation r where r.period_start=m.period_start)", month);
        }
        testUsers.clear();
        testMonths.clear();
    }

    @Test
    void concurrentReservationsAcrossOwnersShareAtomicMonthlyCap() throws Exception {
        LocalDate month = uniqueMonth();
        GenerationBudgetService budget = budgetAt(month, 15);
        GenerationBillingPolicy policy = tinyPolicy(40, 20);
        DispatchedJob first = dispatchedJob(linkedOwner("budget-cap-a"), policy);
        DispatchedJob second = dispatchedJob(linkedOwner("budget-cap-b"), policy);
        DispatchedJob third = dispatchedJob(linkedOwner("budget-cap-c"), policy);

        ConcurrentResult<GenerationBudgetReservation> result = runConcurrently(
                () -> budget.reserve(first.jobId(), first.applicationId(), policy, INPUT_BOUND),
                () -> budget.reserve(second.jobId(), second.applicationId(), policy, INPUT_BOUND),
                () -> budget.reserve(third.jobId(), third.applicationId(), policy, INPUT_BOUND)
        );

        assertThat(result.values()).hasSize(2);
        assertThat(result.errors()).hasSize(1);
        assertThat(result.errors().getFirst()).isInstanceOf(GenerationBudgetFailure.Exhausted.class);
        assertThat(result.values()).extracting(GenerationBudgetReservation::reservedMicros)
                .containsOnly(RESERVED_MICROS);
        assertThat(monthReserved(month)).isEqualTo(40);
        assertThat(monthSpent(month)).isZero();
        assertThat(reservationCount(month)).isEqualTo(2);
        assertThat(budget.status(policy).remainingMicros()).isZero();
        assertThat(budget.status(policy).periodStart()).isEqualTo(month);
    }

    @Test
    void sameJobCannotReserveTwice() {
        LocalDate month = uniqueMonth();
        GenerationBudgetService budget = budgetAt(month, 10);
        GenerationBillingPolicy policy = tinyPolicy(200, 40);
        DispatchedJob job = dispatchedJob(linkedOwner("budget-dup"), policy);

        GenerationBudgetReservation first = budget.reserve(job.jobId(), job.applicationId(), policy, INPUT_BOUND);
        assertThat(first.reservedMicros()).isEqualTo(RESERVED_MICROS);
        assertThatThrownBy(() -> budget.reserve(job.jobId(), job.applicationId(), policy, INPUT_BOUND))
                .isInstanceOf(GenerationBudgetFailure.AlreadyReserved.class);
        assertThat(reservationCount(month)).isEqualTo(1);
        assertThat(monthReserved(month)).isEqualTo(RESERVED_MICROS);
        assertThat(jdbc.queryForObject(
                "select count(*) from letter_generation_input where job_id=?",
                Integer.class,
                job.jobId())).isZero();
    }

    @Test
    void settleReplayIsIdempotentAndLateUsageKeepsOriginalMonthAfterUnknownAndTrash() {
        LocalDate originalMonth = uniqueMonth();
        LocalDate laterMonth = uniqueMonth();
        GenerationBudgetService original = budgetAt(originalMonth, 12);
        GenerationBillingPolicy policy = tinyPolicy(200, 40);
        DispatchedJob job = dispatchedJob(linkedOwner("budget-late"), policy);

        GenerationBudgetReservation reservation = original.reserve(
                job.jobId(), job.applicationId(), policy, INPUT_BOUND);
        original.hold(reservation);
        original.hold(reservation);
        assertThat(reservationStatus(reservation.id())).isEqualTo("HELD");
        assertThat(monthReserved(originalMonth)).isEqualTo(RESERVED_MICROS);

        markUnknown(job.jobId());
        jdbc.update("update job_application set trashed_at=current_timestamp where id=?", job.applicationId());

        GenerationBudgetService later = budgetAt(laterMonth, 2);
        GenerationUsage usage = new GenerationUsage(5, 5);
        later.settle(reservation, usage);
        later.settle(reservation, usage);
        later.hold(reservation);

        long settled = policy.costMicros(5, 5);
        assertThat(reservationStatus(reservation.id())).isEqualTo("SETTLED");
        assertThat(monthSpent(originalMonth)).isEqualTo(settled);
        assertThat(monthReserved(originalMonth)).isZero();
        assertThat(monthExists(laterMonth)).isFalse();
        assertThat(later.status(policy).periodStart()).isEqualTo(laterMonth);
        assertThat(later.status(policy).spentMicros()).isZero();
        assertThat(later.status(policy).reservedMicros()).isZero();
        assertThat(jdbc.queryForObject(
                "select status from letter_generation_job where id=?",
                String.class,
                job.jobId())).isEqualTo("OUTCOME_UNKNOWN");
        assertThat(jdbc.queryForObject(
                "select trashed_at is not null from job_application where id=?",
                Boolean.class,
                job.applicationId())).isTrue();
    }

    @Test
    void utcMonthBoundarySelectsPeriodFromClockInstant() {
        LocalDate may = uniqueMonthStarting(5);
        LocalDate june = may.plusMonths(1);
        testMonths.add(june);
        GenerationBillingPolicy policy = tinyPolicy(200, 40);
        UUID owner = linkedOwner("budget-utc");
        DispatchedJob mayJob = dispatchedJob(owner, policy);
        GenerationBudgetService endOfMay = new GenerationBudgetService(
                store,
                Clock.fixed(Instant.parse(may.withDayOfMonth(may.lengthOfMonth()) + "T23:59:59Z"), ZoneOffset.UTC)
        );
        GenerationBudgetReservation mayReservation = endOfMay.reserve(
                mayJob.jobId(), mayJob.applicationId(), policy, INPUT_BOUND);
        assertThat(endOfMay.status(policy).periodStart()).isEqualTo(may);
        assertThat(reservationPeriod(mayReservation.id())).isEqualTo(may);

        markUnknown(mayJob.jobId());
        DispatchedJob juneJob = dispatchedJob(owner, policy);
        GenerationBudgetService startOfJune = new GenerationBudgetService(
                store,
                Clock.fixed(Instant.parse(june + "T00:00:00Z"), ZoneOffset.UTC)
        );
        GenerationBudgetReservation juneReservation = startOfJune.reserve(
                juneJob.jobId(), juneJob.applicationId(), policy, INPUT_BOUND);
        assertThat(startOfJune.status(policy).periodStart()).isEqualTo(june);
        assertThat(reservationPeriod(juneReservation.id())).isEqualTo(june);
        assertThat(monthReserved(may)).isEqualTo(RESERVED_MICROS);
        assertThat(monthReserved(june)).isEqualTo(RESERVED_MICROS);
    }

    @Test
    void actualUsageAboveReservedBlocksMonthWithoutReducingSettledAmount() {
        LocalDate month = uniqueMonth();
        GenerationBudgetService budget = budgetAt(month, 8);
        GenerationBillingPolicy policy = tinyPolicy(200, 40);
        DispatchedJob first = dispatchedJob(linkedOwner("budget-over-a"), policy);
        DispatchedJob second = dispatchedJob(linkedOwner("budget-over-b"), policy);

        GenerationBudgetReservation reservation = budget.reserve(
                first.jobId(), first.applicationId(), policy, INPUT_BOUND);
        GenerationUsage overage = new GenerationUsage(30, 10);
        long settled = policy.costMicros(30, 10);
        assertThat(settled).isGreaterThan(reservation.reservedMicros());

        budget.settle(reservation, overage);

        assertThat(monthSpent(month)).isEqualTo(settled);
        assertThat(monthReserved(month)).isZero();
        assertThat(monthBlocked(month)).isTrue();
        assertThat(budget.status(policy).blocked()).isTrue();
        assertThat(budget.status(policy).remainingMicros()).isZero();
        assertThatThrownBy(() -> budget.reserve(second.jobId(), second.applicationId(), policy, INPUT_BOUND))
                .isInstanceOf(GenerationBudgetFailure.Exhausted.class);
        assertThat(reservationCount(month)).isEqualTo(1);
    }

    @Test
    void sqlKeepsImmutableRateSnapshotCompositeJobFkAndPastPolicy() {
        LocalDate month = uniqueMonth();
        GenerationBudgetService budget = budgetAt(month, 20);
        GenerationBillingPolicy current = tinyPolicy(200, 40);
        UUID owner = linkedOwner("budget-sql");
        UUID other = linkedOwner("budget-sql-other");
        UUID legacyOwner = linkedOwner("budget-sql-legacy");
        DispatchedJob currentJob = dispatchedJob(owner, current);
        UUID legacyApplication = application(legacyOwner);
        UUID legacyJob = insertJob(
                legacyOwner,
                legacyApplication,
                "letter-generation-v1",
                "legacy-provider",
                "legacy-model",
                "QUEUED"
        );

        GenerationBudgetReservation reservation = budget.reserve(
                currentJob.jobId(), currentJob.applicationId(), current, INPUT_BOUND);

        assertThat(jdbc.queryForObject(
                "select policy_version from letter_generation_job where id=?",
                String.class,
                legacyJob)).isEqualTo("letter-generation-v1");
        assertThat(jdbc.queryForObject(
                "select provider_name from letter_generation_job where id=?",
                String.class,
                legacyJob)).isEqualTo("legacy-provider");
        assertThat(jdbc.queryForObject(
                "select input_rate_micros_per_million from generation_budget_reservation where id=?",
                Long.class,
                reservation.id())).isEqualTo(current.inputRateMicrosPerMillion());
        assertThat(jdbc.queryForObject(
                "select output_rate_micros_per_million from generation_budget_reservation where id=?",
                Long.class,
                reservation.id())).isEqualTo(current.outputRateMicrosPerMillion());
        assertThat(jdbc.queryForObject(
                "select monthly_limit_micros from generation_budget_reservation where id=?",
                Long.class,
                reservation.id())).isEqualTo(current.monthlyLimitMicros());

        assertThatThrownBy(() -> jdbc.update(
                "update generation_budget_reservation set input_rate_micros_per_million=? where id=?",
                current.inputRateMicrosPerMillion() + 1,
                reservation.id()))
                .isInstanceOf(DataAccessException.class)
                .hasMessageContaining("immutable");
        assertThatThrownBy(() -> jdbc.update(
                "update generation_budget_reservation set reserved_micros=? where id=?",
                reservation.reservedMicros() + 1,
                reservation.id()))
                .isInstanceOf(DataAccessException.class)
                .hasMessageContaining("immutable");
        assertThat(jdbc.queryForObject(
                "select input_rate_micros_per_million from generation_budget_reservation where id=?",
                Long.class,
                reservation.id())).isEqualTo(current.inputRateMicrosPerMillion());

        DispatchedJob foreignJob = dispatchedJob(other, current);
        assertThatThrownBy(() -> jdbc.update("""
                insert into generation_budget_reservation(
                    id, job_id, application_id, owner_id, period_start, policy_version, provider_name, model_name,
                    currency, monthly_limit_micros, per_call_limit_micros, input_rate_micros_per_million,
                    output_rate_micros_per_million, input_tokens_upper_bound, max_output_tokens, reserved_micros,
                    status, created_at)
                values (?, ?, ?, ?, ?, ?, ?, ?, 'USD', ?, ?, ?, ?, ?, ?, ?, 'RESERVED', ?)
                """,
                UUID.randomUUID(),
                foreignJob.jobId(),
                currentJob.applicationId(),
                owner,
                month,
                current.version(),
                current.providerName(),
                current.modelName(),
                current.monthlyLimitMicros(),
                current.perCallLimitMicros(),
                current.inputRateMicrosPerMillion(),
                current.outputRateMicrosPerMillion(),
                INPUT_BOUND,
                current.maxOutputTokens(),
                RESERVED_MICROS,
                OffsetDateTime.ofInstant(Instant.parse(month + "T00:00:00Z"), ZoneOffset.UTC)
        )).isInstanceOf(DataIntegrityViolationException.class);
        assertThat(jdbc.queryForObject(
                "select policy_version from letter_generation_job where id=?",
                String.class,
                legacyJob)).isEqualTo("letter-generation-v1");
        assertThat(jdbc.queryForObject(
                "select count(*) from letter_generation_input where owner_id in (?, ?)",
                Integer.class,
                owner,
                legacyOwner)).isZero();
    }

    private GenerationBudgetService budgetAt(LocalDate month, int dayOfMonth) {
        int day = Math.min(dayOfMonth, month.lengthOfMonth());
        return new GenerationBudgetService(
                store,
                Clock.fixed(Instant.parse(month.withDayOfMonth(day) + "T12:00:00Z"), ZoneOffset.UTC)
        );
    }

    private LocalDate uniqueMonth() {
        return uniqueMonthStarting(1);
    }

    private LocalDate uniqueMonthStarting(int monthOfYear) {
        int year = 2099 + MONTH_OFFSET.getAndIncrement();
        LocalDate month = LocalDate.of(year, monthOfYear, 1);
        while (monthExists(month) || monthExists(month.plusMonths(1))) {
            month = LocalDate.of(2099 + MONTH_OFFSET.getAndIncrement(), monthOfYear, 1);
        }
        testMonths.add(month);
        return month;
    }

    @Test
    void reviewedTransmissionIsImmutableAndPromptUsesOnlyReviewedText() {
        UUID owner = linkedOwner("reviewed");
        UUID applicationId = application(owner);
        UUID job = UUID.randomUUID();
        jdbc.update("""
                insert into letter_generation_job(id, application_id, owner_id, request_id, creation_fingerprint,
                    application_revision, preparation_revision, policy_version,
                    incomplete_source_acknowledged, external_transmission_confirmed,
                    possible_duplicate_cost_acknowledged, status, provider_name, model_name,
                    company_name, posting_title, reviewed_transmission_text)
                values (?, ?, ?, ?, ?, 0, 0, 'gemini-free-v1', true, true, false, 'QUEUED',
                    'Google Gemini', 'gemini-3.5-flash-lite', 'Example', 'Backend', 'Synthetic reviewed text')
                """, job, applicationId, owner, UUID.randomUUID(), FINGERPRINT);
        var prompt = generationJobs.loadPrompt(new com.applytrack.lettergeneration.application.ClaimedGenerationJob(
                job, applicationId, owner, UUID.randomUUID(), 1)).orElseThrow();
        assertThat(prompt.sources()).isEmpty();
        assertThat(prompt.reviewedTransmissionText()).isEqualTo("Synthetic reviewed text");
        assertThatThrownBy(() -> jdbc.update(
                "update letter_generation_job set reviewed_transmission_text='changed' where id=?", job))
                .isInstanceOf(DataAccessException.class);
        assertThat(jdbc.queryForObject("select reviewed_transmission_text from letter_generation_job where id=?",
                String.class, job)).isEqualTo("Synthetic reviewed text");
    }

    private GenerationBillingPolicy tinyPolicy(long monthlyLimitMicros, long perCallLimitMicros) {
        return new GenerationBillingPolicy(
                "budget-test-v1",
                "TestProvider",
                "test-model",
                "USD",
                monthlyLimitMicros,
                perCallLimitMicros,
                1_000_000L,
                1_000_000L,
                10,
                false,
                false,
                "https://example.test/data-policy",
                "synthetic budget fixture"
        );
    }

    private UUID linkedOwner(String prefix) {
        UUID id = identities.link("google", prefix + "-" + UUID.randomUUID());
        testUsers.add(id);
        return id;
    }

    private UUID application(UUID owner) {
        UUID id = UUID.randomUUID();
        jdbc.update("""
                insert into job_application(
                    id, owner_id, request_id, company_name, posting_title, deadline_kind, submission_status)
                values (?, ?, ?, 'Example', 'Backend', 'UNKNOWN', 'PREPARING')
                """, id, owner, UUID.randomUUID());
        return id;
    }

    private DispatchedJob dispatchedJob(UUID owner, GenerationBillingPolicy policy) {
        UUID applicationId = application(owner);
        UUID jobId = insertJob(
                owner,
                applicationId,
                policy.version(),
                policy.providerName(),
                policy.modelName(),
                "DISPATCHED"
        );
        return new DispatchedJob(jobId, applicationId, owner);
    }

    private UUID insertJob(
            UUID owner,
            UUID applicationId,
            String policyVersion,
            String providerName,
            String modelName,
            String status
    ) {
        UUID jobId = UUID.randomUUID();
        OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
        if ("DISPATCHED".equals(status)) {
            jdbc.update("""
                    insert into letter_generation_job(
                        id, application_id, owner_id, request_id, creation_fingerprint,
                        application_revision, preparation_revision, policy_version,
                        incomplete_source_acknowledged, external_transmission_confirmed,
                        possible_duplicate_cost_acknowledged, status, provider_name, model_name,
                        company_name, posting_title, claim_token, claim_generation, attempt_count,
                        lease_until, started_at, dispatched_at)
                    values (?, ?, ?, ?, ?, 0, 0, ?, true, true, false, 'DISPATCHED', ?, ?,
                            'Example', 'Backend', ?, 1, 1, ?, ?, ?)
                    """,
                    jobId,
                    applicationId,
                    owner,
                    UUID.randomUUID(),
                    FINGERPRINT,
                    policyVersion,
                    providerName,
                    modelName,
                    UUID.randomUUID(),
                    now.plusHours(1),
                    now.minusMinutes(1),
                    now.minusMinutes(1));
        } else {
            jdbc.update("""
                    insert into letter_generation_job(
                        id, application_id, owner_id, request_id, creation_fingerprint,
                        application_revision, preparation_revision, policy_version,
                        incomplete_source_acknowledged, external_transmission_confirmed,
                        possible_duplicate_cost_acknowledged, status, provider_name, model_name,
                        company_name, posting_title)
                    values (?, ?, ?, ?, ?, 0, 0, ?, true, true, false, 'QUEUED', ?, ?,
                            'Example', 'Backend')
                    """,
                    jobId,
                    applicationId,
                    owner,
                    UUID.randomUUID(),
                    FINGERPRINT,
                    policyVersion,
                    providerName,
                    modelName);
        }
        return jobId;
    }

    private void markUnknown(UUID jobId) {
        jdbc.update("""
                update letter_generation_job
                   set status='OUTCOME_UNKNOWN',
                       claim_token=null,
                       lease_until=null,
                       finished_at=current_timestamp
                 where id=?
                """, jobId);
    }

    private long monthReserved(LocalDate month) {
        Long value = jdbc.queryForObject(
                "select reserved_micros from generation_budget_month where period_start=?",
                Long.class,
                month);
        return value == null ? 0 : value;
    }

    private long monthSpent(LocalDate month) {
        Long value = jdbc.queryForObject(
                "select spent_micros from generation_budget_month where period_start=?",
                Long.class,
                month);
        return value == null ? 0 : value;
    }

    private boolean monthBlocked(LocalDate month) {
        Boolean value = jdbc.queryForObject(
                "select blocked from generation_budget_month where period_start=?",
                Boolean.class,
                month);
        return Boolean.TRUE.equals(value);
    }

    private boolean monthExists(LocalDate month) {
        Integer count = jdbc.queryForObject(
                "select count(*) from generation_budget_month where period_start=?",
                Integer.class,
                month);
        return count != null && count > 0;
    }

    private int reservationCount(LocalDate month) {
        Integer count = jdbc.queryForObject(
                "select count(*) from generation_budget_reservation where period_start=?",
                Integer.class,
                month);
        return count == null ? 0 : count;
    }

    private String reservationStatus(UUID reservationId) {
        return jdbc.queryForObject(
                "select status from generation_budget_reservation where id=?",
                String.class,
                reservationId);
    }

    private LocalDate reservationPeriod(UUID reservationId) {
        return jdbc.queryForObject(
                "select period_start from generation_budget_reservation where id=?",
                LocalDate.class,
                reservationId);
    }

    @SafeVarargs
    private <T> ConcurrentResult<T> runConcurrently(Callable<T>... calls) throws Exception {
        try (var executor = Executors.newFixedThreadPool(calls.length)) {
            var barrier = new CyclicBarrier(calls.length);
            List<Callable<T>> tasks = new ArrayList<>();
            for (Callable<T> call : calls) {
                tasks.add(() -> {
                    barrier.await(10, TimeUnit.SECONDS);
                    return call.call();
                });
            }
            var values = new ArrayList<T>();
            var errors = new ArrayList<Throwable>();
            for (var future : executor.invokeAll(tasks, 20, TimeUnit.SECONDS)) {
                try {
                    values.add(future.get());
                } catch (Exception error) {
                    errors.add(error.getCause() == null ? error : error.getCause());
                }
            }
            return new ConcurrentResult<>(values, errors);
        }
    }

    private record DispatchedJob(UUID jobId, UUID applicationId, UUID ownerId) {
    }

    private record ConcurrentResult<T>(List<T> values, List<Throwable> errors) {
    }
}
