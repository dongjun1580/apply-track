package com.applytrack.extraction.application;

import com.applytrack.extraction.application.parser.CaptureOcrProvider;
import com.applytrack.extraction.domain.CaptureOcrLimits;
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

public final class CaptureExtractionService implements CaptureExtractionOperations {
    private final CaptureExtractionStore store;
    private final CaptureOcrProvider provider;
    private final CaptureImageProbe images;
    private final Clock clock;
    private final boolean enabled;

    public CaptureExtractionService(
            CaptureExtractionStore store,
            CaptureOcrProvider provider,
            CaptureImageProbe images,
            Clock clock,
            boolean enabled
    ) {
        this.store = Objects.requireNonNull(store, "Capture extraction store is required");
        this.provider = provider == null
                ? com.applytrack.extraction.application.parser.UnavailableCaptureOcrProvider.INSTANCE
                : provider;
        this.images = Objects.requireNonNull(images, "Capture image probe is required");
        this.clock = Objects.requireNonNull(clock, "Clock is required");
        this.enabled = enabled;
    }

    public CreateCaptureExtractionResult request(
            UUID owner,
            UUID applicationId,
            UUID captureId,
            CreateExtractionInput input
    ) {
        if (owner == null || applicationId == null || captureId == null || input == null) {
            throw new ExtractionFailure.Invalid();
        }
        store.findVisibleParent(owner, applicationId)
                .orElseThrow(ExtractionFailure.MissingApplication::new);
        String fingerprint = ExtractionFingerprints.captureCreation(captureId, input.retryOf());
        var existing = store.findByOwnerKindRequest(owner, input.requestId());
        if (existing.isPresent()) {
            return replay(existing.get(), applicationId, captureId, fingerprint);
        }
        if (!enabled || !provider.available()) {
            throw new ExtractionFailure.Unavailable();
        }
        CaptureSourceSnapshot source = store.findCaptureSource(owner, applicationId, captureId)
                .orElseThrow(ExtractionFailure.MissingCapture::new);
        if (source.applicationTrashed()) {
            throw new ExtractionFailure.MissingApplication();
        }
        if (source.captureHidden() || !source.fileReady()
                || !CaptureOcrLimits.acceptedMedia(source.mediaType())) {
            throw new ExtractionFailure.MissingCapture();
        }
        if (!"PREPARING".equals(source.submissionStatus())) {
            throw new ExtractionFailure.Closed();
        }
        requireOcrLimits(owner, source);
        String engine = provider.engine();
        if (engine == null || engine.isBlank()) {
            throw new ExtractionFailure.Unavailable();
        }
        return store.insertNew(owner, applicationId, captureId, input, fingerprint, engine, nowMicros());
    }

    public CaptureExtractionPage list(UUID owner, UUID applicationId, UUID captureId, int page, int size) {
        if (owner == null || applicationId == null || captureId == null
                || page < 0 || size < 1 || size > ExtractionLimits.MAX_LIST_PAGE_SIZE) {
            throw new ExtractionFailure.Invalid();
        }
        store.findVisibleParent(owner, applicationId)
                .orElseThrow(ExtractionFailure.MissingApplication::new);
        store.findCaptureSource(owner, applicationId, captureId)
                .orElseThrow(ExtractionFailure.MissingCapture::new);
        return store.listOwnedCapture(owner, applicationId, captureId, page, size);
    }

    public CaptureHistoryPage history(UUID owner, UUID applicationId, int page, int size) {
        if (owner == null || applicationId == null
                || page < 0 || size < 1 || size > ExtractionLimits.MAX_LIST_PAGE_SIZE) {
            throw new ExtractionFailure.Invalid();
        }
        store.findVisibleParent(owner, applicationId)
                .orElseThrow(ExtractionFailure.MissingApplication::new);
        return store.listCaptureHistory(owner, applicationId, page, size);
    }

    public CaptureExtractionView get(UUID owner, UUID applicationId, UUID extractionId) {
        if (owner == null || applicationId == null || extractionId == null) {
            throw new ExtractionFailure.Invalid();
        }
        store.findVisibleParent(owner, applicationId)
                .orElseThrow(ExtractionFailure.MissingApplication::new);
        return CaptureExtractionViews.view(store.findOwned(owner, applicationId, extractionId)
                .orElseThrow(ExtractionFailure.MissingExtraction::new));
    }

    public CaptureExtractionPreview preview(
            UUID owner,
            UUID applicationId,
            UUID extractionId,
            int page,
            int size
    ) {
        if (owner == null || applicationId == null || extractionId == null
                || page < 0 || size < 1 || size > ExtractionLimits.MAX_PREVIEW_PAGE_SIZE) {
            throw new ExtractionFailure.Invalid();
        }
        store.findVisibleParent(owner, applicationId)
                .orElseThrow(ExtractionFailure.MissingApplication::new);
        StoredCaptureExtraction stored = store.findOwned(owner, applicationId, extractionId)
                .orElseThrow(ExtractionFailure.MissingExtraction::new);
        if (!"SUCCEEDED".equals(stored.status())) {
            throw new ExtractionFailure.NotReady();
        }
        String text = store.findSucceededText(owner, applicationId, extractionId)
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
        return new CaptureExtractionPreview(
                stored.id(),
                stored.captureId(),
                stored.completeness(),
                List.copyOf(stored.warnings()),
                List.copyOf(items),
                page,
                size,
                totalElements,
                totalPages
        );
    }

    private void requireOcrLimits(UUID owner, CaptureSourceSnapshot source) {
        if (source.fileSize() > CaptureOcrLimits.MAX_BYTES) {
            throw new ExtractionFailure.LimitExceeded();
        }
        images.probe(owner, source.fileId()).ifPresent(size -> {
            if (CaptureOcrLimits.exceedsOcrBounds(size.width(), size.height())) {
                throw new ExtractionFailure.LimitExceeded();
            }
        });
    }

    private static CreateCaptureExtractionResult replay(
            StoredCaptureExtraction existing,
            UUID applicationId,
            UUID captureId,
            String fingerprint
    ) {
        if (!fingerprint.equals(existing.creationFingerprint())
                || !applicationId.equals(existing.applicationId())
                || !captureId.equals(existing.captureId())) {
            throw new ExtractionFailure.RequestConflict();
        }
        return new CreateCaptureExtractionResult(CaptureExtractionViews.view(existing), false);
    }

    private OffsetDateTime nowMicros() {
        return OffsetDateTime.ofInstant(clock.instant().truncatedTo(ChronoUnit.MICROS), ZoneOffset.UTC);
    }
}
