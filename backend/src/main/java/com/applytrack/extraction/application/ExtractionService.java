package com.applytrack.extraction.application;

import com.applytrack.extraction.application.parser.DocumentTextParser;
import com.applytrack.extraction.application.parser.ParserFailure;
import com.applytrack.extraction.domain.ExtractionFingerprints;
import com.applytrack.extraction.domain.ExtractionLimits;
import com.applytrack.extraction.domain.PreviewChunks;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Objects;
import java.util.UUID;

public final class ExtractionService implements ExtractionOperations {
    private final ExtractionStore store;
    private final DocumentTextParser parser;
    private final Clock clock;
    private final boolean enabled;

    public ExtractionService(ExtractionStore store, DocumentTextParser parser, Clock clock, boolean enabled) {
        this.store = Objects.requireNonNull(store, "Extraction store is required");
        this.parser = Objects.requireNonNull(parser, "Document text parser is required");
        this.clock = Objects.requireNonNull(clock, "Clock is required");
        this.enabled = enabled;
    }

    public CreateExtractionResult request(UUID owner, UUID documentVersionId, CreateExtractionInput input) {
        if (owner == null || documentVersionId == null || input == null) {
            throw new ExtractionFailure.Invalid();
        }
        SourceSnapshot source = store.findOwnedReadySource(owner, documentVersionId)
                .orElseThrow(ExtractionFailure.MissingVersion::new);
        String fingerprint = ExtractionFingerprints.creation(source.documentVersionId(), input.retryOf());
        var existing = store.findByOwnerKindRequest(owner, ExtractionLimits.KIND, input.requestId());
        if (existing.isPresent()) {
            return replay(existing.get(), fingerprint);
        }
        if (!enabled) {
            throw new ExtractionFailure.Unavailable();
        }
        String engine;
        try {
            engine = parser.engine(source.mediaType());
        } catch (ParserFailure error) {
            throw new ExtractionFailure.Unavailable();
        }
        return store.insertNew(owner, documentVersionId, input, fingerprint, engine, nowMicros());
    }

    public ExtractionPage list(UUID owner, UUID documentVersionId, int page, int size) {
        if (owner == null || documentVersionId == null
                || page < 0 || size < 1 || size > ExtractionLimits.MAX_LIST_PAGE_SIZE) {
            throw new ExtractionFailure.Invalid();
        }
        store.findOwnedReadySource(owner, documentVersionId)
                .orElseThrow(ExtractionFailure.MissingVersion::new);
        return store.listOwnedVersion(owner, documentVersionId, page, size);
    }

    public ExtractionView get(UUID owner, UUID extractionId) {
        if (owner == null || extractionId == null) {
            throw new ExtractionFailure.Invalid();
        }
        StoredExtraction stored = store.findOwned(owner, extractionId)
                .orElseThrow(ExtractionFailure.MissingExtraction::new);
        requireDocument(stored);
        return ExtractionViews.view(stored);
    }

    public ExtractionPreview preview(UUID owner, UUID extractionId, int page, int size) {
        if (owner == null || extractionId == null
                || page < 0 || size < 1 || size > ExtractionLimits.MAX_PREVIEW_PAGE_SIZE) {
            throw new ExtractionFailure.Invalid();
        }
        StoredExtraction stored = store.findOwned(owner, extractionId)
                .orElseThrow(ExtractionFailure.MissingExtraction::new);
        requireDocument(stored);
        if (!"SUCCEEDED".equals(stored.status())) {
            throw new ExtractionFailure.NotReady();
        }
        String text = store.findSucceededText(owner, extractionId)
                .orElseThrow(ExtractionFailure.NotReady::new);
        List<String> chunks = PreviewChunks.split(text);
        int totalElements = chunks.size();
        int totalPages = totalElements == 0 ? 0 : (int) Math.ceil((double) totalElements / size);
        int from = (int) Math.min((long) page * size, totalElements);
        int to = (int) Math.min((long) from + size, totalElements);
        List<PreviewItem> items = new java.util.ArrayList<>();
        for (int i = from; i < to; i++) {
            items.add(new PreviewItem(i + 1, chunks.get(i)));
        }
        return new ExtractionPreview(
                stored.id(),
                stored.documentVersionId(),
                stored.completeness(),
                List.copyOf(stored.warnings()),
                List.copyOf(items),
                page,
                size,
                totalElements,
                totalPages
        );
    }

    public ExtractionView review(UUID owner, UUID extractionId, ReviewExtractionInput input) {
        if (owner == null || extractionId == null || input == null) {
            throw new ExtractionFailure.Invalid();
        }
        StoredExtraction stored = store.findOwned(owner, extractionId)
                .orElseThrow(ExtractionFailure.MissingExtraction::new);
        requireDocument(stored);
        return ExtractionViews.view(store.review(owner, extractionId, input.revision(), nowMicros()));
    }

    private static void requireDocument(StoredExtraction stored) {
        if (stored == null || !ExtractionLimits.KIND.equals(stored.kind())
                || stored.documentId() == null || stored.documentVersionId() == null
                || stored.versionNo() <= 0) {
            throw new ExtractionFailure.MissingExtraction();
        }
    }

    private static CreateExtractionResult replay(StoredExtraction existing, String fingerprint) {
        if (!fingerprint.equals(existing.creationFingerprint())) {
            throw new ExtractionFailure.RequestConflict();
        }
        return new CreateExtractionResult(ExtractionViews.view(existing), false);
    }

    private OffsetDateTime nowMicros() {
        return OffsetDateTime.ofInstant(clock.instant().truncatedTo(ChronoUnit.MICROS), ZoneOffset.UTC);
    }
}
