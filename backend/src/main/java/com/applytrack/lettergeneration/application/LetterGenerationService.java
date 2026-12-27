package com.applytrack.lettergeneration.application;

import com.applytrack.files.application.ReadyFileQuery;
import com.applytrack.lettergeneration.domain.LetterGenerationFingerprints;
import com.applytrack.lettergeneration.domain.LetterGenerationLimits;
import com.applytrack.letters.application.LetterOperations;
import com.applytrack.letters.application.LetterView;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Objects;
import java.util.UUID;

public final class LetterGenerationService implements LetterGenerationOperations {
    private final LetterGenerationStore store;
    private final LetterGenerationProvider provider;
    private final ReadyFileQuery files;
    private final LetterOperations letters;
    private final Clock clock;
    private final GenerationBudgetOperations budget;

    public LetterGenerationService(
            LetterGenerationStore store,
            LetterGenerationProvider provider,
            ReadyFileQuery files,
            LetterOperations letters,
            Clock clock
    ) {
        this(store, provider, files, letters, clock, null);
    }

    public LetterGenerationService(
            LetterGenerationStore store,
            LetterGenerationProvider provider,
            ReadyFileQuery files,
            LetterOperations letters,
            Clock clock,
            GenerationBudgetOperations budget
    ) {
        this.store = Objects.requireNonNull(store, "Letter generation store is required");
        this.provider = Objects.requireNonNull(provider, "Letter generation provider is required");
        this.files = Objects.requireNonNull(files, "Ready file query is required");
        this.letters = Objects.requireNonNull(letters, "Letter operations are required");
        this.clock = Objects.requireNonNull(clock, "Clock is required");
        this.budget = budget;
    }

    public CreateLetterGenerationResult request(UUID owner, UUID applicationId, CreateLetterGenerationInput input) {
        if (applicationId == null || input == null) {
            throw new LetterGenerationFailure.Invalid();
        }
        store.requireVisibleApplication(owner, applicationId);
        String fingerprint = fingerprint(applicationId, input);
        var existing = store.findByOwnerRequest(owner, input.requestId());
        if (existing.isPresent()) {
            return replay(existing.get(), fingerprint, input);
        }
        if (provider.transmissionPolicy() != null && provider.transmissionPolicy().requiresReviewedText()) {
            if (input.reviewedTransmission() == null) throw new LetterGenerationFailure.PrivacyReviewRequired();
            input.reviewedTransmission().requireSafe();
        } else if (input.reviewedTransmission() != null) {
            input.reviewedTransmission().requireSafe();
        }
        if (!provider.available()) {
            throw new LetterGenerationFailure.Unavailable();
        }
        if (!input.hasExpectedTarget()) {
            throw new LetterGenerationFailure.ConsentRequired();
        }
        String providerName = provider.providerName();
        String modelName = provider.modelName();
        String policyVersion = provider.policyVersion();
        if (!Objects.equals(providerName, input.expectedProviderName())
                || !Objects.equals(modelName, input.expectedModelName())
                || !Objects.equals(policyVersion, input.policyVersion())) {
            throw new LetterGenerationFailure.PolicyChanged();
        }
        var inserted = store.insertNew(
                owner,
                applicationId,
                input,
                fingerprint,
                providerName,
                modelName,
                nowMicros()
        );
        if (!inserted.created()) {
            input.requireReplayTarget(inserted.stored());
        }
        return new CreateLetterGenerationResult(LetterGenerationViews.view(inserted.stored(), files), inserted.created());
    }

    public LetterGenerationPage<LetterGenerationSummary> list(UUID owner, UUID applicationId, int page, int size) {
        if (applicationId == null || page < 0 || size < 1 || size > LetterGenerationLimits.MAX_PAGE_SIZE) {
            throw new LetterGenerationFailure.Invalid();
        }
        return store.listOwned(owner, applicationId, page, size);
    }

    public LetterGenerationCapabilityView capability(UUID owner, UUID applicationId) {
        if (applicationId == null) {
            throw new LetterGenerationFailure.Invalid();
        }
        store.requireVisibleApplication(owner, applicationId);
        boolean available = provider.available();
        GenerationBillingPolicy policy = provider.policy();
        GenerationBudgetStatus budgetStatus = null;
        if (policy != null && budget != null) {
            budgetStatus = budget.status(policy);
        }
        return new LetterGenerationCapabilityView(
                available,
                available ? provider.policyVersion() : null,
                available ? provider.providerName() : null,
                available ? provider.modelName() : null,
                policy,
                budgetStatus,
                provider.transmissionPolicy()
        );
    }

    public LetterGenerationView get(UUID owner, UUID applicationId, UUID jobId) {
        if (applicationId == null || jobId == null) {
            throw new LetterGenerationFailure.Invalid();
        }
        return LetterGenerationViews.view(
                store.findOwned(owner, applicationId, jobId).orElseThrow(LetterGenerationFailure.MissingJob::new),
                files
        );
    }

    public ImportLetterGenerationResult importCandidate(
            UUID owner,
            UUID applicationId,
            UUID jobId,
            ImportLetterGenerationInput input
    ) {
        if (applicationId == null || jobId == null || input == null) {
            throw new LetterGenerationFailure.Invalid();
        }
        var stored = store.importCandidate(owner, applicationId, jobId, input.requestId(), nowMicros());
        return new ImportLetterGenerationResult(letters.get(owner, applicationId, stored.letter().id()), stored.created());
    }

    private CreateLetterGenerationResult replay(
            StoredLetterGeneration existing,
            String fingerprint,
            CreateLetterGenerationInput input
    ) {
        if (!fingerprint.equals(existing.creationFingerprint())) {
            throw new LetterGenerationFailure.RequestConflict();
        }
        input.requireReplayTarget(existing);
        return new CreateLetterGenerationResult(LetterGenerationViews.view(existing, files), false);
    }

    static String fingerprint(UUID applicationId, CreateLetterGenerationInput input) {
        String original = LetterGenerationFingerprints.creation(
                applicationId,
                input.applicationRevision(),
                input.preparationRevision(),
                input.inputs().stream()
                        .map(item -> new LetterGenerationFingerprints.InputFingerprint(
                                item.kind(),
                                item.documentVersionId(),
                                item.extractionId(),
                                item.reviewRevision()
                        ))
                        .toList(),
                input.incompleteSourceAcknowledged(),
                input.externalTransmissionConfirmed(),
                input.policyVersion(),
                input.retryOf(),
                input.possibleDuplicateCostAcknowledged()
        );
        return input.reviewedTransmission() == null ? original : LetterGenerationFingerprints.reviewed(
                original, input.reviewedTransmission().text(), input.reviewedTransmission().confirmed());
    }

    private OffsetDateTime nowMicros() {
        return OffsetDateTime.ofInstant(clock.instant().truncatedTo(ChronoUnit.MICROS), ZoneOffset.UTC);
    }
}
