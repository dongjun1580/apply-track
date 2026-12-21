package com.applytrack.extraction.application;

import com.applytrack.extraction.application.parser.CaptureOcrProvider;
import com.applytrack.extraction.application.parser.DocumentTextParser;
import com.applytrack.extraction.application.parser.ParsedDocument;
import com.applytrack.extraction.application.parser.ParserFailure;
import com.applytrack.extraction.application.parser.UnavailableCaptureOcrProvider;
import com.applytrack.extraction.domain.CaptureOcrLimits;
import com.applytrack.extraction.domain.ExtractionFailureCodes;
import com.applytrack.extraction.domain.ExtractionLimits;
import com.applytrack.extraction.domain.ExtractionWarnings;
import com.applytrack.files.application.FileDownload;
import com.applytrack.files.application.FileFailure;
import com.applytrack.files.application.FileOperations;
import java.io.IOException;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Objects;

public final class ExtractionWorkerService implements ExtractionWorker {
    private final ExtractionStore store;
    private final CaptureExtractionStore captures;
    private final FileOperations files;
    private final DocumentTextParser parser;
    private final CaptureOcrProvider ocr;
    private final CaptureImageProbe images;
    private final Clock clock;
    private final boolean enabled;

    public ExtractionWorkerService(
            ExtractionStore store,
            FileOperations files,
            DocumentTextParser parser,
            Clock clock,
            boolean enabled
    ) {
        this(store, null, files, parser, UnavailableCaptureOcrProvider.INSTANCE, null, clock, enabled);
    }

    public ExtractionWorkerService(
            ExtractionStore store,
            CaptureExtractionStore captures,
            FileOperations files,
            DocumentTextParser parser,
            CaptureOcrProvider ocr,
            CaptureImageProbe images,
            Clock clock,
            boolean enabled
    ) {
        this.store = Objects.requireNonNull(store, "Extraction store is required");
        this.captures = captures;
        this.files = Objects.requireNonNull(files, "File operations are required");
        this.parser = Objects.requireNonNull(parser, "Document text parser is required");
        this.ocr = ocr == null ? UnavailableCaptureOcrProvider.INSTANCE : ocr;
        this.images = images;
        this.clock = Objects.requireNonNull(clock, "Clock is required");
        this.enabled = enabled;
    }

    public void runOnce() {
        if (!enabled) {
            return;
        }
        try {
            ClaimedJob job = store.claimNext(nowMicros()).orElse(null);
            if (job == null) {
                return;
            }
            process(job);
        } catch (RuntimeException ignored) {
            // Keep the scheduler alive without recording source text or raw errors.
        }
    }

    private void process(ClaimedJob job) {
        if (CaptureOcrLimits.KIND.equals(job.kind())) {
            processCapture(job);
            return;
        }
        processDocument(job);
    }

    private void processDocument(ClaimedJob job) {
        FileDownload download = null;
        try {
            download = files.download(job.ownerId(), job.fileId());
            ParsedDocument parsed = parser.extract(job.mediaType(), download.content(), ExtractionLimits.PARSER_BUDGET);
            Integer pageCount = ExtractionViews.storedPageCount(job.mediaType(), parsed.pageCount());
            if (ExtractionLimits.PDF_MEDIA.equals(job.mediaType())
                    && (pageCount == null || pageCount < 1 || pageCount > 100)) {
                fail(job, ExtractionFailureCodes.INTERNAL_ERROR);
                return;
            }
            boolean stored = store.completeSuccess(
                    job,
                    parsed.text(),
                    parsed.text().length(),
                    pageCount,
                    ExtractionWarnings.SUCCESS,
                    nowMicros()
            );
            if (!stored) {
                preserveTerminal(job);
            }
        } catch (ParserFailure error) {
            fail(job, ExtractionFailureCodes.safe(error.code()));
        } catch (FileFailure error) {
            fail(job, ExtractionFailureCodes.FILE_UNAVAILABLE);
        } catch (RuntimeException error) {
            fail(job, ExtractionFailureCodes.INTERNAL_ERROR);
        } finally {
            closeQuietly(download);
        }
    }

    private void processCapture(ClaimedJob job) {
        FileDownload download = null;
        try {
            if (captures != null && captures.parentTrashed(job.applicationId(), job.ownerId())) {
                fail(job, ExtractionFailureCodes.SOURCE_UNAVAILABLE);
                return;
            }
            if (!ocr.available()) {
                fail(job, ExtractionFailureCodes.INTERNAL_ERROR);
                return;
            }
            if (images != null) {
                var size = images.probe(job.ownerId(), job.fileId());
                if (size.isPresent()
                        && CaptureOcrLimits.exceedsOcrBounds(size.get().width(), size.get().height())) {
                    fail(job, ExtractionFailureCodes.safe("LIMIT_EXCEEDED"));
                    return;
                }
            }
            download = files.download(job.ownerId(), job.fileId());
            ParsedDocument parsed = ocr.extract(job.mediaType(), download.content(), ExtractionLimits.PARSER_BUDGET);
            boolean stored = store.completeSuccess(
                    job,
                    parsed.text(),
                    parsed.text().length(),
                    null,
                    ExtractionWarnings.CAPTURE_SUCCESS,
                    nowMicros()
            );
            if (!stored) {
                preserveTerminal(job);
            }
        } catch (ParserFailure error) {
            fail(job, ExtractionFailureCodes.safe(error.code()));
        } catch (FileFailure error) {
            fail(job, ExtractionFailureCodes.FILE_UNAVAILABLE);
        } catch (RuntimeException error) {
            fail(job, ExtractionFailureCodes.INTERNAL_ERROR);
        } finally {
            closeQuietly(download);
        }
    }

    private void fail(ClaimedJob job, String code) {
        try {
            boolean stored = store.completeFailure(job, ExtractionFailureCodes.safe(code), nowMicros());
            if (!stored) {
                preserveTerminal(job);
            }
        } catch (RuntimeException ignored) {
            preserveTerminal(job);
        }
    }

    private void preserveTerminal(ClaimedJob job) {
        try {
            store.findById(job.id());
        } catch (RuntimeException ignored) {
            // Leave the durable row unchanged when the acknowledgement cannot be confirmed.
        }
    }

    private static void closeQuietly(FileDownload download) {
        if (download == null || download.content() == null) {
            return;
        }
        try {
            download.content().close();
        } catch (IOException ignored) {
            // Parser and worker both close the source stream.
        }
    }

    private OffsetDateTime nowMicros() {
        return OffsetDateTime.ofInstant(clock.instant().truncatedTo(ChronoUnit.MICROS), ZoneOffset.UTC);
    }
}
