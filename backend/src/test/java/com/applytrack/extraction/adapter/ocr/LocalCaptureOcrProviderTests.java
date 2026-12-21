package com.applytrack.extraction.adapter.ocr;

import com.applytrack.extraction.application.parser.ParsedDocument;
import com.applytrack.extraction.application.parser.ParserFailure;
import com.applytrack.files.FileFixtures;
import com.applytrack.files.domain.FileLimits;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.stream.Stream;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class LocalCaptureOcrProviderTests {
    private static final Duration BUDGET = Duration.ofSeconds(30);

    @TempDir
    Path tempDir;

    private FakeTesseractCli fake;
    private Path jobRoot;
    private LocalCaptureOcrProvider provider;

    @BeforeEach
    void setUp() throws Exception {
        fake = FakeTesseractCli.create(tempDir);
        jobRoot = Files.createTempDirectory(tempDir, "ocr-jobs-");
        provider = newProvider(true, fake.executable(), fake.dataPath(), OcrLimits.REQUIRED_VERSION);
    }

    @AfterEach
    void tearDown() throws Exception {
        killRecordedFakeProcesses();
        assertNoJobLeftovers();
    }

    @Test
    void readinessStaysResponsiveWhileOneImageIsBeingRead() throws Exception {
        assertThat(provider.available()).isTrue();
        fake.sleepSeconds(3);
        fake.stdout("queued requests stay responsive");
        try (var threads = java.util.concurrent.Executors.newVirtualThreadPerTaskExecutor()) {
            var extraction = threads.submit(() -> provider.extract(
                    FileLimits.PNG_MEDIA_TYPE, stream(FileFixtures.png()), BUDGET));
            long deadline = System.nanoTime() + Duration.ofSeconds(2).toNanos();
            while (fake.lastArgs().isEmpty() && System.nanoTime() < deadline) Thread.sleep(10);
            assertThat(fake.lastArgs()).isNotEmpty();
            assertThat(threads.submit(provider::available).get(1, java.util.concurrent.TimeUnit.SECONDS)).isTrue();
            assertThat(extraction.get(6, java.util.concurrent.TimeUnit.SECONDS).text())
                    .isEqualTo("queued requests stay responsive");
        }
    }

    @Test
    void reportsStableEngineAndBecomesReadyOnlyForExactVersionAndLanguages() throws Exception {
        assertThat(provider.engine()).isEqualTo("tesseract-5.5.6-kor-eng");
        assertThat(provider.available()).isTrue();
        assertThat(fake.versionProbeCount()).isEqualTo(1);
        assertThat(provider.available()).isTrue();
        assertThat(fake.versionProbeCount()).isEqualTo(1);

        fake.version("tesseract 5.5.5");
        LocalCaptureOcrProvider wrongVersion =
                newProvider(true, fake.executable(), fake.dataPath(), OcrLimits.REQUIRED_VERSION);
        assertThat(wrongVersion.available()).isFalse();
        assertThat(wrongVersion.engine()).isEqualTo("tesseract-5.5.6-kor-eng");

        fake.version("tesseract 5.5.6");
        fake.languages("eng");
        LocalCaptureOcrProvider missingKor =
                newProvider(true, fake.executable(), fake.dataPath(), OcrLimits.REQUIRED_VERSION);
        assertThat(missingKor.available()).isFalse();
    }

    @Test
    void disabledFeatureDeniesNewWorkWhileEngineStaysStable() throws Exception {
        LocalCaptureOcrProvider disabled =
                newProvider(false, fake.executable(), fake.dataPath(), OcrLimits.REQUIRED_VERSION);
        assertThat(disabled.available()).isFalse();
        assertThat(disabled.engine()).isEqualTo("tesseract-5.5.6-kor-eng");
        CloseTrackingStream stream = stream(FileFixtures.png());
        assertThatThrownBy(() -> disabled.extract(FileLimits.PNG_MEDIA_TYPE, stream, BUDGET))
                .isInstanceOf(ParserFailure.class)
                .extracting(error -> ((ParserFailure) error).code())
                .isEqualTo("PARSE_FAILED");
        assertThat(stream.closed()).isTrue();
        assertThat(fake.versionProbeCount()).isEqualTo(0);
    }

    @Test
    void normalizesNativeLineBreaksAndRejectsControlsThatPreviewCannotDisplay() throws Exception {
        fake.stdout("first\r\nsecond\rthird\ffourth");
        assertThat(provider.extract(FileLimits.PNG_MEDIA_TYPE, stream(FileFixtures.png()), BUDGET).text())
                .isEqualTo("first\nsecond\nthird\nfourth");
        fake.stdout("hidden\u0085control");
        assertFailure(FileLimits.PNG_MEDIA_TYPE, FileFixtures.png(), "PARSE_FAILED");
    }

    @Test
    void extractsPngAndJpegUsingFixedNativeArguments() throws Exception {
        fake.stdout("문항 본문\nEnglish line\n");
        CloseTrackingStream png = stream(FileFixtures.png());
        ParsedDocument parsedPng = provider.extract(FileLimits.PNG_MEDIA_TYPE, png, BUDGET);
        assertThat(parsedPng.text()).isEqualTo("문항 본문\nEnglish line\n");
        assertThat(parsedPng.pageCount()).isNull();
        assertThat(parsedPng.warnings()).containsExactly("OCR_UNVERIFIED", "LAYOUT_UNVERIFIED");
        assertThat(png.closed()).isTrue();
        assertFixedOcrArgs();
        assertThat(fake.lastOmp()).isEqualTo("1");

        fake.stdout("jpeg text");
        CloseTrackingStream jpeg = stream(FileFixtures.jpeg());
        ParsedDocument parsedJpeg = provider.extract(FileLimits.JPEG_MEDIA_TYPE, jpeg, BUDGET);
        assertThat(parsedJpeg.text()).isEqualTo("jpeg text");
        assertThat(parsedJpeg.pageCount()).isNull();
        assertThat(jpeg.closed()).isTrue();
        assertNoJobLeftovers();
    }

    @Test
    void rejectsUnsupportedMismatchCorruptEmptyAndBlankResults() throws Exception {
        assertFailure(FileLimits.PDF_MEDIA_TYPE, FileFixtures.png(), "UNSUPPORTED_MEDIA");
        assertFailure(FileLimits.JPEG_MEDIA_TYPE, FileFixtures.png(), "UNSUPPORTED_MEDIA");
        assertFailure(FileLimits.PNG_MEDIA_TYPE, FileFixtures.jpeg(), "UNSUPPORTED_MEDIA");
        assertFailure(FileLimits.PNG_MEDIA_TYPE, FileFixtures.malformedPng(), "PARSE_FAILED");
        assertFailure(FileLimits.PNG_MEDIA_TYPE, new byte[0], "PARSE_FAILED");

        fake.stdout("   \n");
        assertFailure(FileLimits.PNG_MEDIA_TYPE, FileFixtures.png(), "NO_EXTRACTABLE_TEXT");

        fake.stdoutBytes(new byte[] {(byte) 0xFF, (byte) 0xFE, 0x61});
        assertFailure(FileLimits.PNG_MEDIA_TYPE, FileFixtures.png(), "PARSE_FAILED");

        fake.stdout("ok");
        fake.exitCode(1);
        assertFailure(FileLimits.PNG_MEDIA_TYPE, FileFixtures.png(), "PARSE_FAILED");
    }

    @Test
    void enforcesInputStdoutAndOcrImageLimits() throws Exception {
        byte[] tooLarge = new byte[(int) FileLimits.MAX_BYTES + 1];
        tooLarge[0] = (byte) 0x89;
        tooLarge[1] = 0x50;
        tooLarge[2] = 0x4E;
        tooLarge[3] = 0x47;
        assertFailure(FileLimits.PNG_MEDIA_TYPE, tooLarge, "LIMIT_EXCEEDED");

        fake.stdout("a".repeat(100_001));
        assertFailure(FileLimits.PNG_MEDIA_TYPE, FileFixtures.png(), "LIMIT_EXCEEDED");

        fake.stdout("ok");
        assertFailure(FileLimits.PNG_MEDIA_TYPE, raster("png", 6001, 1), "LIMIT_EXCEEDED");
        assertFailure(FileLimits.PNG_MEDIA_TYPE, raster("png", 4000, 3001), "LIMIT_EXCEEDED");
        assertFailure(FileLimits.JPEG_MEDIA_TYPE, raster("jpeg", 6001, 1), "LIMIT_EXCEEDED");
    }

    @Test
    void timesOutHangingProcessAndDescendantsThenAllowsNextCall() throws Exception {
        fake.spawnChildSleep(30);
        fake.sleepSeconds(30);
        CloseTrackingStream stream = stream(FileFixtures.png());
        long started = System.nanoTime();
        assertThatThrownBy(() -> provider.extract(FileLimits.PNG_MEDIA_TYPE, stream, Duration.ofSeconds(1)))
                .isInstanceOf(ParserFailure.class)
                .extracting(error -> ((ParserFailure) error).code())
                .isEqualTo("TIMEOUT");
        assertThat(Duration.ofNanos(System.nanoTime() - started)).isLessThan(Duration.ofSeconds(8));
        assertThat(stream.closed()).isTrue();
        assertRecordedProcessDead(fake.parentPid());
        assertThat(fake.childPid()).isNotNull();
        assertRecordedProcessDead(fake.childPid());
        assertThat(fake.grandchildPid()).isNotNull();
        assertRecordedProcessDead(fake.grandchildPid());
        assertNoJobLeftovers();

        fake.clearSleep();
        fake.stdout("after-timeout");
        ParsedDocument parsed = provider.extract(FileLimits.PNG_MEDIA_TYPE, stream(FileFixtures.png()), BUDGET);
        assertThat(parsed.text()).isEqualTo("after-timeout");
    }

    @Test
    void killsRetainedDescendantAfterParentExitsOnTerm() throws Exception {
        fake.spawnChildSleep(30);
        fake.sleepSeconds(30);
        CloseTrackingStream stream = stream(FileFixtures.png());
        assertThatThrownBy(() -> provider.extract(FileLimits.PNG_MEDIA_TYPE, stream, Duration.ofSeconds(1)))
                .isInstanceOf(ParserFailure.class)
                .extracting(error -> ((ParserFailure) error).code())
                .isEqualTo("TIMEOUT");
        assertThat(stream.closed()).isTrue();
        Long parent = fake.parentPid();
        Long child = fake.childPid();
        Long grandchild = fake.grandchildPid();
        assertThat(parent).isNotNull();
        assertThat(child).isNotNull();
        assertThat(grandchild).isNotNull();
        assertRecordedProcessDead(parent);
        assertThat(ProcessHandle.of(child).map(ProcessHandle::isAlive).orElse(false)).isFalse();
        assertThat(ProcessHandle.of(grandchild).map(ProcessHandle::isAlive).orElse(false)).isFalse();
        assertThat(provider.available()).isTrue();
        assertNoJobLeftovers();
    }

    @Test
    void drainsLargeStderrWithoutDeadlockOrReturningNativeDiagnostics() throws Exception {
        fake.stderr("native-secret-path /tmp/hidden\n".repeat(20_000));
        fake.stdout("visible text");
        ParsedDocument parsed = provider.extract(
                FileLimits.PNG_MEDIA_TYPE, stream(FileFixtures.png()), BUDGET);
        assertThat(parsed.text()).isEqualTo("visible text");
        assertThat(parsed.text()).doesNotContain("native-secret-path");
    }

    @Test
    void closesStreamsOnNullBudgetTimeoutAndReadFailure() throws Exception {
        assertThatThrownBy(() -> provider.extract(FileLimits.PNG_MEDIA_TYPE, null, BUDGET))
                .isInstanceOf(ParserFailure.class)
                .extracting(error -> ((ParserFailure) error).code())
                .isEqualTo("PARSE_FAILED");

        CloseTrackingStream expired = stream(FileFixtures.png());
        assertThatThrownBy(() -> provider.extract(FileLimits.PNG_MEDIA_TYPE, expired, Duration.ZERO))
                .isInstanceOf(ParserFailure.class)
                .extracting(error -> ((ParserFailure) error).code())
                .isEqualTo("TIMEOUT");
        assertThat(expired.closed()).isTrue();

        FailingReadStream failing = new FailingReadStream();
        assertThatThrownBy(() -> provider.extract(FileLimits.PNG_MEDIA_TYPE, failing, BUDGET))
                .isInstanceOf(ParserFailure.class)
                .extracting(error -> ((ParserFailure) error).code())
                .isEqualTo("PARSE_FAILED");
        assertThat(failing.closed()).isTrue();
    }

    @Test
    void probeTimeoutKeepsProviderUnavailable() throws Exception {
        fake.probeSleepSeconds(5);
        LocalCaptureOcrProvider slow = new LocalCaptureOcrProvider(
                true,
                fake.executable(),
                fake.dataPath(),
                jobRoot,
                Duration.ofMillis(200),
                OcrLimits.REQUIRED_VERSION);
        assertThat(slow.available()).isFalse();
        assertThat(slow.engine()).isEqualTo("tesseract-5.5.6-kor-eng");
    }

    @Test
    void rejectsRelativeExecutableWithoutLaunchingUserPaths() {
        LocalCaptureOcrProvider relative = new LocalCaptureOcrProvider(
                true,
                Path.of("tesseract"),
                fake.dataPath(),
                jobRoot,
                Duration.ofSeconds(5),
                OcrLimits.REQUIRED_VERSION);
        assertThat(relative.available()).isFalse();
    }

    private LocalCaptureOcrProvider newProvider(
            boolean enabled, Path executable, Path dataPath, String requiredVersion) {
        return new LocalCaptureOcrProvider(
                enabled, executable, dataPath, jobRoot, Duration.ofSeconds(5), requiredVersion);
    }

    private void assertFixedOcrArgs() throws IOException {
        List<String> args = fake.lastArgs().lines().toList();
        assertThat(args).hasSize(10);
        assertThat(Path.of(args.get(0)).isAbsolute()).isTrue();
        assertThat(args.get(0)).contains("applytrack-ocr-");
        assertThat(args.subList(1, 10)).containsExactly(
                "stdout", "-l", "kor+eng", "--oem", "1", "--psm", "6", "--tessdata-dir",
                fake.dataPath().toString());
    }

    private void assertFailure(String mediaType, byte[] content, String code) {
        CloseTrackingStream stream = stream(content);
        assertThatThrownBy(() -> provider.extract(mediaType, stream, BUDGET))
                .isInstanceOf(ParserFailure.class)
                .extracting(error -> ((ParserFailure) error).code())
                .isEqualTo(code);
        assertThat(stream.closed()).isTrue();
        assertThat(List.of(
                "PDF_PROTECTED", "NO_EXTRACTABLE_TEXT", "LIMIT_EXCEEDED",
                "PARSE_FAILED", "TIMEOUT", "UNSUPPORTED_MEDIA")).contains(code);
    }

    private void killRecordedFakeProcesses() throws IOException {
        if (fake == null) {
            return;
        }
        destroyPidTree(fake.grandchildPid());
        destroyPidTree(fake.childPid());
        destroyPidTree(fake.parentPid());
    }

    private static void destroyPidTree(Long pid) {
        if (pid == null) {
            return;
        }
        ProcessHandle.of(pid).ifPresent(handle -> {
            handle.descendants().forEach(ProcessHandle::destroyForcibly);
            handle.destroyForcibly();
        });
    }

    private static void assertRecordedProcessDead(Long pid) {
        assertThat(pid).isNotNull();
        assertThat(ProcessHandle.of(pid).map(ProcessHandle::isAlive).orElse(false)).isFalse();
    }

    private void assertNoJobLeftovers() throws IOException {
        if (jobRoot == null || !Files.exists(jobRoot)) {
            return;
        }
        try (Stream<Path> leftovers = Files.list(jobRoot)) {
            assertThat(leftovers.filter(path -> path.getFileName().toString().startsWith("applytrack-ocr-")))
                    .isEmpty();
        }
    }

    private static byte[] raster(String format, int width, int height) throws IOException {
        BufferedImage image = new BufferedImage(width, height, BufferedImage.TYPE_BYTE_GRAY);
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            if (!ImageIO.write(image, format, out)) {
                throw new IOException("ImageIO writer unavailable: " + format);
            }
            return out.toByteArray();
        } finally {
            image.flush();
        }
    }

    private static CloseTrackingStream stream(byte[] content) {
        return new CloseTrackingStream(content);
    }

    private static final class CloseTrackingStream extends ByteArrayInputStream {
        private boolean closed;

        private CloseTrackingStream(byte[] content) {
            super(content);
        }

        boolean closed() {
            return closed;
        }

        @Override
        public void close() throws IOException {
            closed = true;
            super.close();
        }
    }

    private static final class FailingReadStream extends InputStream {
        private boolean closed;

        boolean closed() {
            return closed;
        }

        @Override
        public int read() throws IOException {
            throw new IOException("synthetic-read-failure");
        }

        @Override
        public void close() {
            closed = true;
        }
    }
}
