package com.applytrack.lettergeneration.adapter.persistence;

import com.applytrack.lettergeneration.application.ClaimedGenerationJob;
import com.applytrack.lettergeneration.application.CreateLetterGenerationInput;
import com.applytrack.lettergeneration.application.GenerationPrompt;
import com.applytrack.lettergeneration.application.GenerationPromptSource;
import com.applytrack.lettergeneration.application.LetterGenerationAnswerView;
import com.applytrack.lettergeneration.application.LetterGenerationFailure;
import com.applytrack.lettergeneration.application.LetterGenerationInputRef;
import com.applytrack.lettergeneration.application.LetterGenerationPage;
import com.applytrack.lettergeneration.application.LetterGenerationPostingView;
import com.applytrack.lettergeneration.application.LetterGenerationQuestionView;
import com.applytrack.lettergeneration.application.LetterGenerationStore;
import com.applytrack.lettergeneration.application.LetterGenerationStore.DispatchMark;
import com.applytrack.lettergeneration.application.LetterGenerationSummary;
import com.applytrack.lettergeneration.application.StoredLetterGeneration;
import com.applytrack.lettergeneration.application.StoredLetterGenerationInput;
import com.applytrack.lettergeneration.domain.LetterGenerationFailureCodes;
import com.applytrack.lettergeneration.domain.LetterGenerationLimits;
import com.applytrack.letters.application.LetterAnswerView;
import com.applytrack.letters.application.LetterFailure;
import com.applytrack.letters.application.LetterPostingView;
import com.applytrack.letters.application.StoredLetter;
import com.applytrack.letters.application.StoredLetterInput;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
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
public class JdbcLetterGenerationStore implements LetterGenerationStore {
    private final JdbcTemplate jdbc;
    private final TransactionTemplate write;

    public JdbcLetterGenerationStore(JdbcTemplate jdbc, PlatformTransactionManager manager) {
        this.jdbc = jdbc;
        this.write = new TransactionTemplate(manager);
        this.write.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.write.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
    }

    public void requireVisibleApplication(UUID owner, UUID applicationId) {
        if (findVisibleApplication(owner, applicationId).isEmpty()) {
            throw new LetterGenerationFailure.MissingApplication();
        }
    }

    public Optional<StoredLetterGeneration> findByOwnerRequest(UUID owner, UUID requestId) {
        var rows = jdbc.query(
                "select id, application_id from letter_generation_job where owner_id = ? and request_id = ?",
                (row, index) -> new JobKey(
                        row.getObject("id", UUID.class),
                        row.getObject("application_id", UUID.class)
                ),
                owner,
                requestId
        );
        if (rows.isEmpty()) {
            return Optional.empty();
        }
        JobKey key = rows.getFirst();
        return findOwned(owner, key.applicationId(), key.id());
    }

    public Optional<StoredLetterGeneration> findOwned(UUID owner, UUID applicationId, UUID jobId) {
        requireVisibleApplication(owner, applicationId);
        return loadJob(owner, applicationId, jobId);
    }

    public LetterGenerationPage<LetterGenerationSummary> listOwned(UUID owner, UUID applicationId, int page, int size) {
        requireVisibleApplication(owner, applicationId);
        Long total = jdbc.queryForObject(
                "select count(*) from letter_generation_job where application_id = ? and owner_id = ?",
                Long.class,
                applicationId,
                owner
        );
        long totalElements = total == null ? 0 : total;
        List<LetterGenerationSummary> items = jdbc.query("""
                select j.id, j.application_id, j.status, j.application_revision, j.preparation_revision,
                       j.policy_version, j.provider_name, j.model_name, j.retry_of, j.failure_code,
                       j.created_at, j.started_at, j.finished_at,
                       (select v.id from letter_version v
                         where v.generation_job_id = j.id and v.parent_letter_id is null) as imported_letter_id
                from letter_generation_job j
                where j.application_id = ? and j.owner_id = ?
                order by j.created_at desc, j.id
                limit ? offset ?
                """, (row, index) -> new LetterGenerationSummary(
                row.getObject("id", UUID.class),
                row.getObject("application_id", UUID.class),
                row.getString("status"),
                row.getLong("application_revision"),
                row.getLong("preparation_revision"),
                row.getString("policy_version"),
                row.getString("provider_name"),
                row.getString("model_name"),
                row.getObject("retry_of", UUID.class),
                row.getObject("imported_letter_id", UUID.class),
                row.getString("failure_code"),
                row.getObject("created_at", OffsetDateTime.class),
                row.getObject("started_at", OffsetDateTime.class),
                row.getObject("finished_at", OffsetDateTime.class)
        ), applicationId, owner, size, (long) page * size);
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / size);
        return new LetterGenerationPage<>(items, page, size, totalElements, totalPages);
    }

    public InsertedGeneration insertNew(
            UUID owner,
            UUID applicationId,
            CreateLetterGenerationInput input,
            String fingerprint,
            String providerName,
            String modelName,
            OffsetDateTime now
    ) {
        try {
            return write.execute(tx -> insertLocked(
                    owner, applicationId, input, fingerprint, providerName, modelName, now));
        } catch (DataIntegrityViolationException error) {
            requireVisibleApplication(owner, applicationId);
            var replay = findByOwnerRequest(owner, input.requestId());
            if (replay.isPresent()) {
                if (!fingerprint.equals(replay.get().creationFingerprint())) {
                    throw new LetterGenerationFailure.RequestConflict();
                }
                input.requireReplayTarget(replay.get());
                return new InsertedGeneration(replay.get(), false);
            }
            if (hasActiveApplication(applicationId)) {
                throw new LetterGenerationFailure.InProgress();
            }
            if (countActiveOwner(owner) >= LetterGenerationLimits.MAX_PENDING_PER_OWNER) {
                throw new LetterGenerationFailure.RateLimited();
            }
            throw error;
        }
    }

    public Optional<ClaimedGenerationJob> claimNext(OffsetDateTime now) {
        return Optional.ofNullable(write.execute(tx -> claimLocked(now)));
    }

    public Optional<GenerationPrompt> loadPrompt(ClaimedGenerationJob job) {
        var stored = loadJob(job.ownerId(), job.applicationId(), job.id());
        if (stored.isEmpty()) {
            return Optional.empty();
        }
        StoredLetterGeneration generation = stored.get();
        List<GenerationPromptSource> sources = new ArrayList<>();
        for (StoredLetterGenerationInput input : generation.reviewedTransmissionText() == null ? generation.inputs() : List.<StoredLetterGenerationInput>of()) {
            String text = jdbc.query("""
                    select extracted_text from content_extraction
                    where id = ? and owner_id = ? and status = 'SUCCEEDED'
                    """, (row, index) -> row.getString("extracted_text"),
                    input.extractionId(), job.ownerId()).stream().findFirst().orElse(null);
            if (text == null || text.isEmpty()) {
                return Optional.empty();
            }
            sources.add(new GenerationPromptSource(
                    input.kind(), input.documentVersionId(), input.extractionId(), text));
        }
        return Optional.of(new GenerationPrompt(
                generation.id(),
                generation.applicationId(),
                generation.policyVersion(),
                generation.providerName(),
                generation.modelName(),
                generation.posting(),
                sources,
                generation.questions(),
                generation.reviewedTransmissionText()
        ));
    }

    public boolean parentEligible(ClaimedGenerationJob job) {
        Integer count = jdbc.queryForObject("""
                select count(*) from job_application
                where id = ? and owner_id = ? and trashed_at is null and submission_status = 'PREPARING'
                """, Integer.class, job.applicationId(), job.ownerId());
        return count != null && count == 1;
    }

    public DispatchMark markDispatched(ClaimedGenerationJob job, OffsetDateTime now) {
        DispatchMark marked = write.execute(tx -> markDispatchedLocked(job, now));
        return marked == null ? DispatchMark.LOST : marked;
    }

    public boolean completeSuccess(
            ClaimedGenerationJob job,
            List<LetterGenerationAnswerView> answers,
            List<String> warnings,
            OffsetDateTime now
    ) {
        Boolean stored = write.execute(tx -> completeSuccessLocked(job, answers, warnings, now));
        return Boolean.TRUE.equals(stored);
    }

    public boolean completeFailure(ClaimedGenerationJob job, String failureCode, OffsetDateTime now) {
        Integer updated = write.execute(tx -> jdbc.update("""
                update letter_generation_job
                   set status = 'FAILED',
                       failure_code = ?,
                       finished_at = ?,
                       claim_token = null,
                       lease_until = null
                 where id = ?
                   and claim_token = ?
                   and claim_generation = ?
                   and status in ('RUNNING', 'DISPATCHED')
                   and lease_until > ?
                """,
                LetterGenerationFailureCodes.safe(failureCode),
                now,
                job.id(),
                job.claimToken(),
                job.claimGeneration(),
                now
        ));
        return updated != null && updated == 1;
    }

    public boolean completeUnknown(ClaimedGenerationJob job, OffsetDateTime now) {
        Integer updated = write.execute(tx -> jdbc.update("""
                update letter_generation_job
                   set status = 'OUTCOME_UNKNOWN',
                       failure_code = null,
                       finished_at = ?,
                       claim_token = null,
                       lease_until = null
                 where id = ?
                   and claim_token = ?
                   and claim_generation = ?
                   and status = 'DISPATCHED'
                   and lease_until > ?
                """,
                now,
                job.id(),
                job.claimToken(),
                job.claimGeneration(),
                now
        ));
        return updated != null && updated == 1;
    }

    public ImportedGeneration importCandidate(
            UUID owner,
            UUID applicationId,
            UUID jobId,
            UUID requestId,
            OffsetDateTime now
    ) {
        try {
            return write.execute(tx -> importLocked(owner, applicationId, jobId, requestId, now));
        } catch (DataIntegrityViolationException error) {
            requireVisibleApplication(owner, applicationId);
            var replay = findLetterByRequest(applicationId, requestId);
            if (replay.isPresent()) {
                return new ImportedGeneration(replayImport(owner, applicationId, jobId, replay.get()), false);
            }
            throw error;
        }
    }

    private InsertedGeneration insertLocked(
            UUID owner,
            UUID applicationId,
            CreateLetterGenerationInput input,
            String fingerprint,
            String providerName,
            String modelName,
            OffsetDateTime now
    ) {
        lockOwner(owner);
        ApplicationLock application = lockVisibleApplication(owner, applicationId);
        var existing = findByOwnerRequest(owner, input.requestId());
        if (existing.isPresent()) {
            if (!fingerprint.equals(existing.get().creationFingerprint())) {
                throw new LetterGenerationFailure.RequestConflict();
            }
            input.requireReplayTarget(existing.get());
            return new InsertedGeneration(existing.get(), false);
        }
        requirePreparing(application);
        if (application.revision() != input.applicationRevision()
                || application.preparationRevision() != input.preparationRevision()) {
            throw new LetterGenerationFailure.RevisionConflict();
        }
        List<ActiveQuestion> questions = loadActiveQuestions(owner, applicationId);
        requireConfirmedQuestions(questions);
        Map<String, SelectedSource> selected = loadSelectedSources(owner, applicationId);
        List<ResolvedInput> resolved = resolveInputs(owner, input.inputs(), selected);
        requireRetry(owner, applicationId, input);
        int inputSize = inputSize(application, questions, resolved);
        if (inputSize > LetterGenerationLimits.MAX_INPUT_UTF16) {
            throw new LetterGenerationFailure.InputTooLarge();
        }
        if (hasActiveApplication(applicationId)) {
            throw new LetterGenerationFailure.InProgress();
        }
        if (countActiveOwner(owner) >= LetterGenerationLimits.MAX_PENDING_PER_OWNER) {
            throw new LetterGenerationFailure.RateLimited();
        }
        UUID jobId = UUID.randomUUID();
        jdbc.update("""
                insert into letter_generation_job(
                    id, application_id, owner_id, request_id, creation_fingerprint,
                    application_revision, preparation_revision, policy_version,
                    incomplete_source_acknowledged, external_transmission_confirmed,
                    possible_duplicate_cost_acknowledged, retry_of, status, provider_name, model_name,
                    company_name, posting_title, source_url, job_description, qualifications, created_at, reviewed_transmission_text)
                values (?, ?, ?, ?, ?, ?, ?, ?, true, true, ?, ?, 'QUEUED', ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                jobId,
                applicationId,
                owner,
                input.requestId(),
                fingerprint,
                input.applicationRevision(),
                input.preparationRevision(),
                input.policyVersion(),
                input.possibleDuplicateCostAcknowledged(),
                input.retryOf(),
                providerName,
                modelName,
                application.companyName(),
                application.postingTitle(),
                application.sourceUrl(),
                application.jobDescription(),
                application.qualifications(),
                now,
                input.reviewedTransmission() == null ? null : input.reviewedTransmission().text()
        );
        for (ResolvedInput resolvedInput : resolved) {
            jdbc.update("""
                    insert into letter_generation_input(
                        job_id, application_id, owner_id, kind, document_id, document_version_id,
                        file_asset_id, version_no, document_title, extraction_id, review_revision)
                    values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    jobId,
                    applicationId,
                    owner,
                    resolvedInput.kind(),
                    resolvedInput.documentId(),
                    resolvedInput.documentVersionId(),
                    resolvedInput.fileId(),
                    resolvedInput.versionNo(),
                    resolvedInput.documentTitle(),
                    resolvedInput.extractionId(),
                    resolvedInput.reviewRevision()
            );
        }
        for (ActiveQuestion question : questions) {
            jdbc.update("""
                    insert into letter_generation_question(
                        job_id, application_id, owner_id, question_id, position, prompt,
                        limit_value, limit_unit, space_policy)
                    values (?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    jobId,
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
        return new InsertedGeneration(
                loadJob(owner, applicationId, jobId).orElseThrow(LetterGenerationFailure.MissingJob::new),
                true
        );
    }

    private ClaimedGenerationJob claimLocked(OffsetDateTime now) {
        jdbc.update("""
                update letter_generation_job
                   set status = 'OUTCOME_UNKNOWN',
                       finished_at = ?,
                       claim_token = null,
                       lease_until = null
                 where status = 'DISPATCHED' and lease_until <= ?
                """, now, now);
        jdbc.update("""
                update letter_generation_job
                   set status = 'FAILED',
                       failure_code = ?,
                       finished_at = ?,
                       claim_token = null,
                       lease_until = null
                 where status = 'RUNNING' and lease_until <= ? and attempt_count >= ?
                """,
                LetterGenerationFailureCodes.WORKER_INTERRUPTED,
                now,
                now,
                LetterGenerationLimits.MAX_CLAIMS
        );
        for (int i = 0; i < 32; i++) {
            var rows = jdbc.query("""
                    select id, application_id, owner_id, status, attempt_count
                    from letter_generation_job
                    where status = 'QUEUED'
                       or (status = 'RUNNING' and lease_until <= ? and attempt_count < ?)
                    order by created_at, id
                    for update skip locked
                    limit 1
                    """, (row, index) -> new Candidate(
                    row.getObject("id", UUID.class),
                    row.getObject("application_id", UUID.class),
                    row.getObject("owner_id", UUID.class),
                    row.getString("status"),
                    row.getInt("attempt_count")
            ), now, LetterGenerationLimits.MAX_CLAIMS);
            if (rows.isEmpty()) {
                return null;
            }
            Candidate candidate = rows.getFirst();
            UUID token = UUID.randomUUID();
            OffsetDateTime leaseUntil = now.plus(LetterGenerationLimits.LEASE);
            var claimed = jdbc.query("""
                    update letter_generation_job
                       set status = 'RUNNING',
                           claim_token = ?,
                           claim_generation = claim_generation + 1,
                           attempt_count = attempt_count + 1,
                           lease_until = ?,
                           started_at = coalesce(started_at, ?)
                     where id = ?
                    returning id, application_id, owner_id, claim_token, claim_generation
                    """, (row, index) -> new ClaimedGenerationJob(
                    row.getObject("id", UUID.class),
                    row.getObject("application_id", UUID.class),
                    row.getObject("owner_id", UUID.class),
                    row.getObject("claim_token", UUID.class),
                    row.getLong("claim_generation")
            ), token, leaseUntil, now, candidate.id());
            if (!claimed.isEmpty()) {
                return claimed.getFirst();
            }
        }
        return null;
    }

    private DispatchMark markDispatchedLocked(ClaimedGenerationJob job, OffsetDateTime now) {
        var parents = jdbc.query("""
                select id from job_application
                where id = ? and owner_id = ? and trashed_at is null and submission_status = 'PREPARING'
                for update
                """, (row, index) -> row.getObject("id", UUID.class), job.applicationId(), job.ownerId());
        jdbc.query("""
                select id from letter_generation_job
                where id = ? and application_id = ? and owner_id = ?
                for update
                """, (row, index) -> row.getObject("id", UUID.class),
                job.id(), job.applicationId(), job.ownerId());
        if (parents.isEmpty()) {
            return DispatchMark.INELIGIBLE;
        }
        int updated = jdbc.update("""
                update letter_generation_job
                   set status = 'DISPATCHED',
                       dispatched_at = ?,
                       lease_until = ?
                 where id = ?
                   and claim_token = ?
                   and claim_generation = ?
                   and status = 'RUNNING'
                   and lease_until > ?
                """,
                now,
                now.plus(LetterGenerationLimits.LEASE),
                job.id(),
                job.claimToken(),
                job.claimGeneration(),
                now
        );
        return updated == 1 ? DispatchMark.DISPATCHED : DispatchMark.LOST;
    }

    private boolean completeSuccessLocked(
            ClaimedGenerationJob job,
            List<LetterGenerationAnswerView> answers,
            List<String> warnings,
            OffsetDateTime now
    ) {
        int updated = jdbc.update("""
                update letter_generation_job
                   set status = 'SUCCEEDED',
                       failure_code = null,
                       candidate_warnings = ?,
                       finished_at = ?,
                       claim_token = null,
                       lease_until = null
                 where id = ?
                   and claim_token = ?
                   and claim_generation = ?
                   and status = 'DISPATCHED'
                   and lease_until > ?
                """,
                encodeKinds(warnings),
                now,
                job.id(),
                job.claimToken(),
                job.claimGeneration(),
                now
        );
        if (updated != 1) {
            return false;
        }
        for (LetterGenerationAnswerView answer : answers) {
            jdbc.update("""
                    insert into letter_generation_answer(
                        job_id, application_id, owner_id, question_id, position, prompt,
                        limit_value, limit_unit, space_policy, text, used_source_kinds)
                    values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    job.id(),
                    job.applicationId(),
                    job.ownerId(),
                    answer.questionId(),
                    answer.position(),
                    answer.prompt(),
                    answer.limitValue(),
                    answer.limitUnit(),
                    answer.spacePolicy(),
                    answer.text(),
                    encodeKinds(answer.usedSourceKinds())
            );
        }
        return true;
    }

    private ImportedGeneration importLocked(
            UUID owner,
            UUID applicationId,
            UUID jobId,
            UUID requestId,
            OffsetDateTime now
    ) {
        ApplicationLock application = lockVisibleApplication(owner, applicationId);
        var replay = findLetterByRequest(applicationId, requestId);
        if (replay.isPresent()) {
            return new ImportedGeneration(replayImport(owner, applicationId, jobId, replay.get()), false);
        }
        StoredLetterGeneration job = lockOwnedJob(owner, applicationId, jobId);
        var imported = findImportedLetter(jobId);
        if (imported.isPresent()) {
            throw new LetterGenerationFailure.RequestConflict();
        }
        requirePreparing(application);
        if (!"SUCCEEDED".equals(job.status())) {
            throw new LetterGenerationFailure.NotSucceeded();
        }
        if (application.revision() != job.applicationRevision()
                || application.preparationRevision() != job.preparationRevision()
                || !snapshotMatches(owner, application, job)) {
            throw new LetterGenerationFailure.Stale();
        }
        UUID letterId = UUID.randomUUID();
        jdbc.update("""
                insert into letter_version(
                    id, application_id, owner_id, request_id, preparation_revision, origin, status, revision,
                    company_name, posting_title, source_url, job_description, qualifications,
                    created_at, updated_at, generation_job_id)
                values (?, ?, ?, ?, ?, 'AI', 'DRAFT', 0, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                letterId,
                applicationId,
                owner,
                requestId,
                job.preparationRevision(),
                job.posting().companyName(),
                job.posting().postingTitle(),
                job.posting().sourceUrl(),
                job.posting().jobDescription(),
                job.posting().qualifications(),
                now,
                now,
                jobId
        );
        for (StoredLetterGenerationInput input : job.inputs()) {
            jdbc.update("""
                    insert into letter_input(
                        letter_version_id, owner_id, kind, document_id, document_version_id, document_title)
                    values (?, ?, ?, ?, ?, ?)
                    """,
                    letterId,
                    owner,
                    input.kind(),
                    input.documentId(),
                    input.documentVersionId(),
                    input.documentTitle()
            );
        }
        for (LetterGenerationAnswerView answer : job.answers()) {
            jdbc.update("""
                    insert into letter_answer(
                        letter_version_id, application_id, owner_id, question_id, position, prompt,
                        limit_value, limit_unit, space_policy, text)
                    values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    letterId,
                    applicationId,
                    owner,
                    answer.questionId(),
                    answer.position(),
                    answer.prompt(),
                    answer.limitValue(),
                    answer.limitUnit(),
                    answer.spacePolicy(),
                    answer.text()
            );
        }
        return new ImportedGeneration(loadLetter(owner, applicationId, letterId), true);
    }

    private StoredLetter replayImport(UUID owner, UUID applicationId, UUID jobId, LetterReplay existing) {
        if (existing.parentLetterId() != null
                || existing.generationJobId() == null
                || !existing.generationJobId().equals(jobId)) {
            throw new LetterGenerationFailure.RequestConflict();
        }
        return loadLetter(owner, applicationId, existing.id());
    }

    private boolean snapshotMatches(UUID owner, ApplicationLock application, StoredLetterGeneration job) {
        if (!Objects.equals(application.companyName(), job.posting().companyName())
                || !Objects.equals(application.postingTitle(), job.posting().postingTitle())
                || !Objects.equals(application.sourceUrl(), job.posting().sourceUrl())
                || !Objects.equals(application.jobDescription(), job.posting().jobDescription())
                || !Objects.equals(application.qualifications(), job.posting().qualifications())) {
            return false;
        }
        Map<String, SelectedSource> selected = loadSelectedSources(owner, application.id());
        if (selected.size() != job.inputs().size()) {
            return false;
        }
        for (StoredLetterGenerationInput input : job.inputs()) {
            SelectedSource current = selected.get(input.kind());
            if (current == null || !current.documentVersionId().equals(input.documentVersionId())) {
                return false;
            }
            ExtractionSnapshot extraction = findExtraction(owner, input.extractionId()).orElse(null);
            if (extraction == null
                    || !extraction.documentVersionId().equals(input.documentVersionId())
                    || !"SUCCEEDED".equals(extraction.status())
                    || !extraction.reviewed()
                    || extraction.revision() != input.reviewRevision()
                    || extraction.text() == null
                    || extraction.text().isEmpty()) {
                return false;
            }
        }
        List<ActiveQuestion> questions = loadActiveQuestions(owner, application.id());
        if (questions.size() != job.questions().size()) {
            return false;
        }
        for (int i = 0; i < questions.size(); i++) {
            ActiveQuestion current = questions.get(i);
            LetterGenerationQuestionView frozen = job.questions().get(i);
            if (!current.confirmed()
                    || !current.id().equals(frozen.questionId())
                    || current.position() != frozen.position()
                    || !Objects.equals(current.prompt(), frozen.prompt())
                    || !Objects.equals(current.limitValue(), frozen.limitValue())
                    || !Objects.equals(current.limitUnit(), frozen.limitUnit())
                    || !Objects.equals(current.spacePolicy(), frozen.spacePolicy())) {
                return false;
            }
        }
        return true;
    }

    private List<ResolvedInput> resolveInputs(
            UUID owner,
            List<LetterGenerationInputRef> inputs,
            Map<String, SelectedSource> selected
    ) {
        if (!selected.containsKey("RESUME") || !selected.containsKey("COVER_LETTER") || inputs.size() != 2) {
            throw new LetterGenerationFailure.SourceRequired();
        }
        Map<String, LetterGenerationInputRef> byKind = new HashMap<>();
        for (LetterGenerationInputRef input : inputs) {
            byKind.put(input.kind(), input);
        }
        if (!byKind.containsKey("RESUME") || !byKind.containsKey("COVER_LETTER")) {
            throw new LetterGenerationFailure.SourceRequired();
        }
        List<ResolvedInput> resolved = new ArrayList<>();
        for (String kind : List.of("RESUME", "COVER_LETTER")) {
            LetterGenerationInputRef requested = byKind.get(kind);
            SelectedSource current = selected.get(kind);
            if (!current.documentVersionId().equals(requested.documentVersionId())) {
                throw new LetterGenerationFailure.SourceRequired();
            }
            ExtractionSnapshot extraction = findExtraction(owner, requested.extractionId())
                    .orElseThrow(LetterGenerationFailure.MissingExtraction::new);
            if (!extraction.documentVersionId().equals(requested.documentVersionId())
                    || !"DOCUMENT_TEXT".equals(extraction.kind())) {
                throw new LetterGenerationFailure.MissingExtraction();
            }
            if (!"SUCCEEDED".equals(extraction.status())
                    || extraction.text() == null
                    || extraction.text().isEmpty()) {
                throw new LetterGenerationFailure.SourceTextMissing();
            }
            if (!extraction.reviewed() || extraction.revision() != requested.reviewRevision()) {
                throw new LetterGenerationFailure.RevisionConflict();
            }
            resolved.add(new ResolvedInput(
                    kind,
                    current.documentId(),
                    current.documentVersionId(),
                    current.fileId(),
                    current.versionNo(),
                    current.documentTitle(),
                    requested.extractionId(),
                    requested.reviewRevision(),
                    extraction.text()
            ));
        }
        return resolved;
    }

    private void requireRetry(UUID owner, UUID applicationId, CreateLetterGenerationInput input) {
        if (input.retryOf() == null) {
            return;
        }
        StoredLetterGeneration previous = loadJob(owner, applicationId, input.retryOf())
                .orElseThrow(LetterGenerationFailure.MissingJob::new);
        if ("FAILED".equals(previous.status())) {
            return;
        }
        if ("OUTCOME_UNKNOWN".equals(previous.status())) {
            if (!Boolean.TRUE.equals(input.possibleDuplicateCostAcknowledged())
                    || !Boolean.TRUE.equals(input.externalTransmissionConfirmed())) {
                throw new LetterGenerationFailure.InvalidRetry();
            }
            return;
        }
        throw new LetterGenerationFailure.InvalidRetry();
    }

    private int inputSize(ApplicationLock application, List<ActiveQuestion> questions, List<ResolvedInput> inputs) {
        int size = length(application.companyName())
                + length(application.postingTitle())
                + length(application.sourceUrl())
                + length(application.jobDescription())
                + length(application.qualifications());
        for (ActiveQuestion question : questions) {
            size += length(question.prompt());
        }
        for (ResolvedInput input : inputs) {
            size += length(input.text());
        }
        return size;
    }

    private Optional<StoredLetterGeneration> loadJob(UUID owner, UUID applicationId, UUID jobId) {
        var rows = jdbc.query("""
                select id, application_id, owner_id, request_id, creation_fingerprint, status,
                       application_revision, preparation_revision, policy_version,
                       incomplete_source_acknowledged, external_transmission_confirmed,
                       possible_duplicate_cost_acknowledged, retry_of, provider_name, model_name, failure_code,
                       candidate_warnings, company_name, posting_title, source_url, job_description, qualifications,
                       created_at, started_at, dispatched_at, finished_at
                from letter_generation_job
                where id = ? and application_id = ? and owner_id = ?
                """, this::mapHeader, jobId, applicationId, owner);
        if (rows.isEmpty()) {
            return Optional.empty();
        }
        JobHeader header = rows.getFirst();
        return Optional.of(new StoredLetterGeneration(
                header.id(),
                header.applicationId(),
                header.ownerId(),
                header.requestId(),
                header.creationFingerprint(),
                header.status(),
                header.applicationRevision(),
                header.preparationRevision(),
                header.policyVersion(),
                header.incompleteSourceAcknowledged(),
                header.externalTransmissionConfirmed(),
                header.possibleDuplicateCostAcknowledged(),
                header.retryOf(),
                header.providerName(),
                header.modelName(),
                header.failureCode(),
                header.candidateWarnings(),
                header.posting(),
                loadInputs(jobId),
                loadQuestions(jobId),
                loadAnswers(jobId),
                findImportedLetter(jobId).orElse(null),
                header.createdAt(),
                header.startedAt(),
                header.dispatchedAt(),
                header.finishedAt(),
                jdbc.queryForObject("select reviewed_transmission_text from letter_generation_job where id = ?", String.class, jobId)
        ));
    }

    private StoredLetterGeneration lockOwnedJob(UUID owner, UUID applicationId, UUID jobId) {
        var rows = jdbc.query("""
                select id from letter_generation_job
                where id = ? and application_id = ? and owner_id = ?
                for update
                """, (row, index) -> row.getObject("id", UUID.class), jobId, applicationId, owner);
        if (rows.isEmpty()) {
            throw new LetterGenerationFailure.MissingJob();
        }
        return loadJob(owner, applicationId, jobId).orElseThrow(LetterGenerationFailure.MissingJob::new);
    }

    private List<StoredLetterGenerationInput> loadInputs(UUID jobId) {
        return jdbc.query("""
                select kind, document_id, document_version_id, version_no, document_title,
                       extraction_id, review_revision, file_asset_id
                from letter_generation_input
                where job_id = ?
                order by kind
                """, (row, index) -> new StoredLetterGenerationInput(
                row.getString("kind"),
                row.getObject("document_id", UUID.class),
                row.getObject("document_version_id", UUID.class),
                row.getInt("version_no"),
                row.getString("document_title"),
                row.getObject("extraction_id", UUID.class),
                row.getLong("review_revision"),
                row.getObject("file_asset_id", UUID.class)
        ), jobId);
    }

    private List<LetterGenerationQuestionView> loadQuestions(UUID jobId) {
        return jdbc.query("""
                select question_id, position, prompt, limit_value, limit_unit, space_policy
                from letter_generation_question
                where job_id = ?
                order by position, question_id
                """, (row, index) -> new LetterGenerationQuestionView(
                row.getObject("question_id", UUID.class),
                row.getInt("position"),
                row.getString("prompt"),
                row.getObject("limit_value", Integer.class),
                row.getString("limit_unit"),
                row.getString("space_policy")
        ), jobId);
    }

    private List<LetterGenerationAnswerView> loadAnswers(UUID jobId) {
        return jdbc.query("""
                select question_id, position, prompt, limit_value, limit_unit, space_policy, text, used_source_kinds
                from letter_generation_answer
                where job_id = ?
                order by position, question_id
                """, (row, index) -> new LetterGenerationAnswerView(
                row.getObject("question_id", UUID.class),
                row.getInt("position"),
                row.getString("prompt"),
                row.getObject("limit_value", Integer.class),
                row.getString("limit_unit"),
                row.getString("space_policy"),
                row.getString("text"),
                decodeKinds(row.getString("used_source_kinds"))
        ), jobId);
    }

    private Optional<UUID> findImportedLetter(UUID jobId) {
        var rows = jdbc.query(
                "select id from letter_version where generation_job_id = ? and parent_letter_id is null",
                (row, index) -> row.getObject("id", UUID.class),
                jobId
        );
        return rows.stream().findFirst();
    }

    private Optional<LetterReplay> findLetterByRequest(UUID applicationId, UUID requestId) {
        var rows = jdbc.query("""
                select id, generation_job_id, parent_letter_id from letter_version
                where application_id = ? and request_id = ?
                """, (row, index) -> new LetterReplay(
                row.getObject("id", UUID.class),
                row.getObject("generation_job_id", UUID.class),
                row.getObject("parent_letter_id", UUID.class)
        ), applicationId, requestId);
        return rows.stream().findFirst();
    }

    private StoredLetter loadLetter(UUID owner, UUID applicationId, UUID letterId) {
        var rows = jdbc.query("""
                select id, application_id, owner_id, origin, status, confirmed_at, parent_letter_id,
                       revision, preparation_revision, generation_job_id,
                       company_name, posting_title, source_url, job_description, qualifications,
                       created_at, updated_at
                from letter_version
                where id = ? and application_id = ? and owner_id = ?
                """, (row, index) -> new StoredLetter(
                row.getObject("id", UUID.class),
                row.getObject("application_id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getString("origin"),
                row.getString("status"),
                row.getObject("confirmed_at", OffsetDateTime.class),
                row.getObject("parent_letter_id", UUID.class),
                row.getLong("revision"),
                row.getLong("preparation_revision"),
                new LetterPostingView(
                        row.getString("company_name"),
                        row.getString("posting_title"),
                        row.getString("source_url"),
                        row.getString("job_description"),
                        row.getString("qualifications")
                ),
                loadLetterInputs(letterId, owner),
                loadLetterAnswers(letterId),
                row.getObject("created_at", OffsetDateTime.class),
                row.getObject("updated_at", OffsetDateTime.class),
                row.getObject("generation_job_id", UUID.class)
        ), letterId, applicationId, owner);
        if (rows.isEmpty()) {
            throw new LetterFailure.MissingLetter();
        }
        return rows.getFirst();
    }

    private List<StoredLetterInput> loadLetterInputs(UUID letterId, UUID owner) {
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

    private List<LetterAnswerView> loadLetterAnswers(UUID letterId) {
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

    private Map<String, SelectedSource> loadSelectedSources(UUID owner, UUID applicationId) {
        List<SelectedSource> rows = jdbc.query("""
                select s.kind, s.document_id, s.document_version_id, d.title, v.version_no, v.file_asset_id
                from preparation_source s
                join document d on d.id = s.document_id and d.owner_id = s.owner_id
                join document_version v
                  on v.id = s.document_version_id and v.document_id = s.document_id and v.owner_id = s.owner_id
                where s.application_id = ? and s.owner_id = ?
                """, (row, index) -> new SelectedSource(
                row.getString("kind"),
                row.getObject("document_id", UUID.class),
                row.getObject("document_version_id", UUID.class),
                row.getString("title"),
                row.getInt("version_no"),
                row.getObject("file_asset_id", UUID.class)
        ), applicationId, owner);
        Map<String, SelectedSource> selected = new HashMap<>();
        for (SelectedSource source : rows) {
            selected.put(source.kind(), source);
        }
        return selected;
    }

    private Optional<ExtractionSnapshot> findExtraction(UUID owner, UUID extractionId) {
        var rows = jdbc.query("""
                select id, kind, document_version_id, status, reviewed, revision, extracted_text
                from content_extraction
                where id = ? and owner_id = ?
                """, (row, index) -> new ExtractionSnapshot(
                row.getObject("id", UUID.class),
                row.getString("kind"),
                row.getObject("document_version_id", UUID.class),
                row.getString("status"),
                row.getBoolean("reviewed"),
                row.getLong("revision"),
                row.getString("extracted_text")
        ), extractionId, owner);
        return rows.stream().findFirst();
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

    private void requireConfirmedQuestions(List<ActiveQuestion> questions) {
        if (questions.size() < LetterGenerationLimits.MIN_QUESTIONS
                || questions.size() > LetterGenerationLimits.MAX_QUESTIONS) {
            throw new LetterGenerationFailure.QuestionsNotConfirmed();
        }
        for (ActiveQuestion question : questions) {
            if (!question.confirmed()) {
                throw new LetterGenerationFailure.QuestionsNotConfirmed();
            }
        }
    }

    private Optional<ApplicationLock> findVisibleApplication(UUID owner, UUID applicationId) {
        var rows = jdbc.query("""
                select id, submission_status, revision, preparation_revision, company_name, posting_title,
                       source_url, job_description, qualifications
                from job_application
                where id = ? and owner_id = ? and trashed_at is null
                """, this::mapApplication, applicationId, owner);
        return rows.stream().findFirst();
    }

    private ApplicationLock lockVisibleApplication(UUID owner, UUID applicationId) {
        var rows = jdbc.query("""
                select id, submission_status, revision, preparation_revision, company_name, posting_title,
                       source_url, job_description, qualifications
                from job_application
                where id = ? and owner_id = ? and trashed_at is null
                for update
                """, this::mapApplication, applicationId, owner);
        if (rows.isEmpty()) {
            throw new LetterGenerationFailure.MissingApplication();
        }
        return rows.getFirst();
    }

    private void lockOwner(UUID owner) {
        var rows = jdbc.query("select id from app_user where id = ? for update",
                (row, index) -> row.getObject("id", UUID.class), owner);
        if (rows.isEmpty()) {
            throw new LetterGenerationFailure.MissingApplication();
        }
    }

    private boolean hasActiveApplication(UUID applicationId) {
        Integer count = jdbc.queryForObject("""
                select count(*) from letter_generation_job
                where application_id = ? and status in ('QUEUED', 'RUNNING', 'DISPATCHED')
                """, Integer.class, applicationId);
        return count != null && count > 0;
    }

    private int countActiveOwner(UUID owner) {
        Integer count = jdbc.queryForObject("""
                select count(*) from letter_generation_job
                where owner_id = ? and status in ('QUEUED', 'RUNNING', 'DISPATCHED')
                """, Integer.class, owner);
        return count == null ? 0 : count;
    }

    private static void requirePreparing(ApplicationLock application) {
        if (!"PREPARING".equals(application.submissionStatus())) {
            throw new LetterGenerationFailure.Closed();
        }
    }

    private ApplicationLock mapApplication(ResultSet row, int index) throws SQLException {
        return new ApplicationLock(
                row.getObject("id", UUID.class),
                row.getString("submission_status"),
                row.getLong("revision"),
                row.getLong("preparation_revision"),
                row.getString("company_name"),
                row.getString("posting_title"),
                row.getString("source_url"),
                row.getString("job_description"),
                row.getString("qualifications")
        );
    }

    private JobHeader mapHeader(ResultSet row, int index) throws SQLException {
        return new JobHeader(
                row.getObject("id", UUID.class),
                row.getObject("application_id", UUID.class),
                row.getObject("owner_id", UUID.class),
                row.getObject("request_id", UUID.class),
                row.getString("creation_fingerprint"),
                row.getString("status"),
                row.getLong("application_revision"),
                row.getLong("preparation_revision"),
                row.getString("policy_version"),
                row.getBoolean("incomplete_source_acknowledged"),
                row.getBoolean("external_transmission_confirmed"),
                row.getBoolean("possible_duplicate_cost_acknowledged"),
                row.getObject("retry_of", UUID.class),
                row.getString("provider_name"),
                row.getString("model_name"),
                row.getString("failure_code"),
                decodeKinds(row.getString("candidate_warnings")),
                new LetterGenerationPostingView(
                        row.getString("company_name"),
                        row.getString("posting_title"),
                        row.getString("source_url"),
                        row.getString("job_description"),
                        row.getString("qualifications")
                ),
                row.getObject("created_at", OffsetDateTime.class),
                row.getObject("started_at", OffsetDateTime.class),
                row.getObject("dispatched_at", OffsetDateTime.class),
                row.getObject("finished_at", OffsetDateTime.class)
        );
    }

    private static int length(String value) {
        return value == null ? 0 : value.length();
    }

    private static String encodeKinds(List<String> kinds) {
        StringBuilder json = new StringBuilder("[");
        for (int i = 0; i < kinds.size(); i++) {
            if (i > 0) {
                json.append(',');
            }
            json.append('"').append(kinds.get(i)).append('"');
        }
        return json.append(']').toString();
    }

    private static List<String> decodeKinds(String raw) {
        if (raw == null || raw.length() < 2) {
            return List.of();
        }
        String body = raw.substring(1, raw.length() - 1).trim();
        if (body.isEmpty()) {
            return List.of();
        }
        List<String> kinds = new ArrayList<>();
        for (String part : body.split(",")) {
            String trimmed = part.trim();
            if (trimmed.length() >= 2 && trimmed.startsWith("\"") && trimmed.endsWith("\"")) {
                kinds.add(trimmed.substring(1, trimmed.length() - 1));
            }
        }
        return List.copyOf(kinds);
    }

    private record ApplicationLock(
            UUID id,
            String submissionStatus,
            long revision,
            long preparationRevision,
            String companyName,
            String postingTitle,
            String sourceUrl,
            String jobDescription,
            String qualifications
    ) {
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

    private record SelectedSource(
            String kind,
            UUID documentId,
            UUID documentVersionId,
            String documentTitle,
            int versionNo,
            UUID fileId
    ) {
    }

    private record ExtractionSnapshot(
            UUID id,
            String kind,
            UUID documentVersionId,
            String status,
            boolean reviewed,
            long revision,
            String text
    ) {
    }

    private record ResolvedInput(
            String kind,
            UUID documentId,
            UUID documentVersionId,
            UUID fileId,
            int versionNo,
            String documentTitle,
            UUID extractionId,
            long reviewRevision,
            String text
    ) {
    }

    private record JobHeader(
            UUID id,
            UUID applicationId,
            UUID ownerId,
            UUID requestId,
            String creationFingerprint,
            String status,
            long applicationRevision,
            long preparationRevision,
            String policyVersion,
            boolean incompleteSourceAcknowledged,
            boolean externalTransmissionConfirmed,
            boolean possibleDuplicateCostAcknowledged,
            UUID retryOf,
            String providerName,
            String modelName,
            String failureCode,
            List<String> candidateWarnings,
            LetterGenerationPostingView posting,
            OffsetDateTime createdAt,
            OffsetDateTime startedAt,
            OffsetDateTime dispatchedAt,
            OffsetDateTime finishedAt
    ) {
    }

    private record JobKey(UUID id, UUID applicationId) {
    }

    private record Candidate(UUID id, UUID applicationId, UUID ownerId, String status, int attemptCount) {
    }

    private record LetterReplay(UUID id, UUID generationJobId, UUID parentLetterId) {
    }
}
