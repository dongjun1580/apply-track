package com.applytrack.extraction.adapter.ocr;

import com.applytrack.extraction.application.parser.CaptureOcrProvider;
import com.applytrack.extraction.application.parser.ParsedDocument;
import com.applytrack.extraction.application.parser.ParserFailure;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.CodingErrorAction;
import java.nio.charset.StandardCharsets;
import java.nio.file.FileVisitResult;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.SimpleFileVisitor;
import java.nio.file.attribute.BasicFileAttributes;
import java.nio.file.attribute.PosixFilePermission;
import java.time.Duration;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.Iterator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicReference;
import java.util.logging.Level;
import java.util.logging.Logger;
import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.ImageInputStream;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Component;

@Component("LocalCaptureOcrProvider")
public final class LocalCaptureOcrProvider implements CaptureOcrProvider {
    private static final Logger LOG = Logger.getLogger(LocalCaptureOcrProvider.class.getName());
    private static final List<String> SUCCESS_WARNINGS = List.of("OCR_UNVERIFIED", "LAYOUT_UNVERIFIED");
    private static final byte[] PNG_SIGNATURE = {
            (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A
    };
    private static final byte[] JPEG_SIGNATURE = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF};
    private static final Set<PosixFilePermission> DIR_PRIVATE = EnumSet.of(
            PosixFilePermission.OWNER_READ,
            PosixFilePermission.OWNER_WRITE,
            PosixFilePermission.OWNER_EXECUTE);
    private static final Set<PosixFilePermission> FILE_PRIVATE = EnumSet.of(
            PosixFilePermission.OWNER_READ,
            PosixFilePermission.OWNER_WRITE);

    private final boolean enabled;
    private final Path executable;
    private final Path dataPath;
    private final Path tempRoot;
    private final Duration probeBudget;
    private final String requiredVersion;

    private volatile Boolean cachedReady;
    private volatile boolean unusable;
    private Process liveProcess;
    private ProcessHandle liveRoot;
    private final Set<ProcessHandle> trackedHandles = new LinkedHashSet<>();
    private Thread stdoutDrain;
    private Thread stderrDrain;
    private boolean drainUnconfirmed;

    @Autowired
    public LocalCaptureOcrProvider(
            @Value("${applytrack.ocr.enabled:true}") boolean enabled,
            @Value("${applytrack.ocr.executable:/opt/applytrack/ocr/bin/tesseract}") String executable,
            @Value("${applytrack.ocr.data-path:/opt/applytrack/ocr/share/tessdata}") String dataPath
    ) {
        this(
                enabled,
                pathOrNull(executable),
                pathOrNull(dataPath),
                Path.of(System.getProperty("java.io.tmpdir")).toAbsolutePath().normalize(),
                OcrLimits.DEFAULT_PROBE_BUDGET,
                OcrLimits.REQUIRED_VERSION);
    }

    LocalCaptureOcrProvider(
            boolean enabled,
            Path executable,
            Path dataPath,
            Path tempRoot,
            Duration probeBudget,
            String requiredVersion
    ) {
        this.enabled = enabled;
        this.executable = executable;
        this.dataPath = dataPath;
        this.tempRoot = tempRoot;
        this.probeBudget = probeBudget == null ? OcrLimits.DEFAULT_PROBE_BUDGET : probeBudget;
        this.requiredVersion = requiredVersion == null || requiredVersion.isBlank()
                ? OcrLimits.REQUIRED_VERSION
                : requiredVersion;
    }

    @Override
    public boolean available() {
        if (unusable || !enabled) {
            return false;
        }
        if (cachedReady != null) {
            return cachedReady;
        }
        synchronized (this) {
            if (unusable) return false;
            if (cachedReady == null) cachedReady = probeReady();
            return cachedReady;
        }
    }

    @Override
    public String engine() {
        return OcrLimits.ENGINE;
    }

    @Override
    public synchronized ParsedDocument extract(String mediaType, InputStream content, Duration budget) {
        ParserFailure failure = null;
        Path jobDir = null;
        try {
            if (unusable) {
                throw new ParserFailure("PARSE_FAILED");
            }
            if (!confirmIdle()) {
                throw new ParserFailure("PARSE_FAILED");
            }
            if (!available()) {
                throw new ParserFailure("PARSE_FAILED");
            }
            OcrTimeBudget timeBudget = OcrTimeBudget.start(capBudget(budget));
            if (content == null) {
                throw new ParserFailure("PARSE_FAILED");
            }
            String expectedFormat = expectedFormat(mediaType);
            jobDir = createPrivateJobDirectory();
            Path inputFile = jobDir.resolve("capture.bin");
            copyBounded(content, inputFile, timeBudget);
            restrictFile(inputFile);
            inspectImageMetadata(inputFile, expectedFormat, timeBudget);
            timeBudget.check();
            byte[] stdout = runOcr(inputFile, timeBudget);
            String text = decodeStdout(stdout);
            if (text.isBlank()) {
                throw new ParserFailure("NO_EXTRACTABLE_TEXT");
            }
            if (text.length() > OcrLimits.MAX_TEXT_UTF16) {
                throw new ParserFailure("LIMIT_EXCEEDED");
            }
            return new ParsedDocument(text, null, SUCCESS_WARNINGS);
        } catch (ParserFailure error) {
            failure = error;
            throw error;
        } catch (RuntimeException error) {
            failure = new ParserFailure("PARSE_FAILED");
            throw failure;
        } finally {
            closeQuietly(content);
            cleanupJob(jobDir);
            if (!confirmIdle()) {
                unusable = true;
            }
            if (failure != null) {
                LOG.log(Level.WARNING, "capture ocr failed code={0}", failure.code());
            }
        }
    }

    private boolean probeReady() {
        if (!configuredPathsReady()) {
            return false;
        }
        try {
            NativeOutput version = runNative(
                    List.of(executable.toString(), "--version"),
                    probeBudget,
                    OcrLimits.MAX_PROBE_STDOUT_BYTES);
            if (version.exitCode() != 0 || !versionExact(decodeProbe(version.stdout()), requiredVersion)) {
                return false;
            }
            NativeOutput langs = runNative(
                    List.of(executable.toString(), "--list-langs", "--tessdata-dir", dataPath.toString()),
                    probeBudget,
                    OcrLimits.MAX_PROBE_STDOUT_BYTES);
            return langs.exitCode() == 0 && hasRequiredLanguages(decodeProbe(langs.stdout()));
        } catch (ParserFailure error) {
            return false;
        } finally {
            if (!confirmIdle()) {
                unusable = true;
            }
        }
    }

    private boolean configuredPathsReady() {
        return executable != null
                && dataPath != null
                && tempRoot != null
                && executable.isAbsolute()
                && dataPath.isAbsolute()
                && tempRoot.isAbsolute()
                && Files.isRegularFile(executable)
                && Files.isExecutable(executable)
                && Files.isDirectory(dataPath)
                && Files.isDirectory(tempRoot);
    }

    private byte[] runOcr(Path inputFile, OcrTimeBudget budget) {
        NativeOutput output = runNative(
                List.of(
                        executable.toString(),
                        inputFile.toAbsolutePath().toString(),
                        "stdout",
                        "-l",
                        "kor+eng",
                        "--oem",
                        "1",
                        "--psm",
                        "6",
                        "--tessdata-dir",
                        dataPath.toString()),
                budget.remaining(),
                OcrLimits.MAX_STDOUT_BYTES);
        budget.check();
        if (output.stdoutOverflow()) {
            throw new ParserFailure("LIMIT_EXCEEDED");
        }
        if (output.exitCode() != 0) {
            throw new ParserFailure("PARSE_FAILED");
        }
        return output.stdout();
    }

    private NativeOutput runNative(List<String> command, Duration budget, int stdoutLimit) {
        if (command.isEmpty() || !Path.of(command.getFirst()).isAbsolute()) {
            throw new ParserFailure("PARSE_FAILED");
        }
        OcrTimeBudget timeBudget = OcrTimeBudget.start(budget);
        Process process = null;
        Thread stdoutThread = null;
        Thread stderrThread = null;
        AtomicReference<byte[]> stdout = new AtomicReference<>(new byte[0]);
        AtomicBoolean stdoutOverflow = new AtomicBoolean(false);
        AtomicBoolean stdoutFailed = new AtomicBoolean(false);
        AtomicBoolean stderrFailed = new AtomicBoolean(false);
        NativeOutput result = null;
        ParserFailure failure = null;
        drainUnconfirmed = false;
        try {
            ProcessBuilder builder = new ProcessBuilder(new ArrayList<>(command));
            builder.redirectErrorStream(false);
            builder.environment().put("OMP_THREAD_LIMIT", "1");
            process = builder.start();
            liveProcess = process;
            rememberDescendants(process);
            Process running = process;
            stdoutThread = startDrain("ocr-stdout", () -> {
                DrainResult drained = drainBounded(running.getInputStream(), stdoutLimit);
                stdout.set(drained.bytes());
                stdoutOverflow.set(drained.overflow());
            }, stdoutFailed);
            stderrThread = startDrain("ocr-stderr", () -> drainDiscard(running.getErrorStream()), stderrFailed);
            boolean exited = waitForExit(process, timeBudget);
            if (!exited) {
                throw new ParserFailure("TIMEOUT");
            }
            if (anyKnownAlive()) {
                throw new ParserFailure("PARSE_FAILED");
            }
            joinDrain(stdoutThread, timeBudget);
            joinDrain(stderrThread, timeBudget);
            if (stdoutFailed.get() || stderrFailed.get()) {
                throw new ParserFailure("PARSE_FAILED");
            }
            result = new NativeOutput(process.exitValue(), stdout.get(), stdoutOverflow.get());
        } catch (ParserFailure error) {
            failure = error;
        } catch (IOException | RuntimeException error) {
            failure = new ParserFailure("PARSE_FAILED");
        } finally {
            settleNative(process, stdoutThread, stderrThread);
        }
        if (failure != null) {
            throw failure;
        }
        if (result == null || anyKnownAlive() || drainsAlive()) {
            throw new ParserFailure("PARSE_FAILED");
        }
        return result;
    }

    private static Thread startDrain(String name, DrainTask task, AtomicBoolean failed) {
        Thread thread = new Thread(() -> {
            try {
                task.run();
            } catch (IOException | RuntimeException error) {
                failed.set(true);
            }
        }, name);
        thread.setDaemon(true);
        thread.start();
        return thread;
    }

    private static DrainResult drainBounded(InputStream input, int limit) throws IOException {
        ByteArrayOutputStream collected = new ByteArrayOutputStream();
        byte[] buffer = new byte[OcrLimits.READ_BUFFER];
        boolean overflow = false;
        try (input) {
            int read;
            while ((read = input.read(buffer)) != -1) {
                if (!overflow) {
                    if (collected.size() + read > limit) {
                        overflow = true;
                    } else {
                        collected.write(buffer, 0, read);
                    }
                }
            }
        }
        return new DrainResult(collected.toByteArray(), overflow);
    }

    private static void drainDiscard(InputStream input) throws IOException {
        byte[] buffer = new byte[OcrLimits.READ_BUFFER];
        try (input) {
            while (input.read(buffer) != -1) {
                // Native stderr is discarded and never logged or returned.
            }
        }
    }

    private boolean waitForExit(Process process, OcrTimeBudget budget) {
        rememberDescendants(process);
        while (true) {
            rememberDescendants(process);
            long sliceMillis;
            try {
                long remainingMillis = Math.max(0L, budget.remaining().toMillis());
                if (remainingMillis <= 0L) {
                    rememberDescendants(process);
                    return !process.isAlive();
                }
                sliceMillis = Math.min(OcrLimits.PROCESS_POLL_MILLIS, remainingMillis);
            } catch (ParserFailure timeout) {
                rememberDescendants(process);
                return !process.isAlive();
            }
            try {
                if (process.waitFor(Math.max(1L, sliceMillis), TimeUnit.MILLISECONDS)) {
                    rememberDescendants(process);
                    return true;
                }
            } catch (InterruptedException interrupted) {
                Thread.currentThread().interrupt();
                throw new ParserFailure("PARSE_FAILED");
            }
        }
    }

    private void settleNative(Process process, Thread stdoutThread, Thread stderrThread) {
        if (process != null) {
            liveProcess = process;
            rememberDescendants(process);
        } else {
            rememberDescendants(liveProcess);
        }
        stdoutDrain = stdoutThread;
        stderrDrain = stderrThread;
        long deadlineNanos = System.nanoTime() + OcrLimits.TERMINATION_GRACE.toNanos();
        try {
            if (anyKnownAlive()) {
                cleanupUntil(deadlineNanos);
            }
            // Terminate before closing pipes: a reader can hold the pipe monitor while blocked.
            closeProcessStreams(process != null ? process : liveProcess);
            interruptQuietly(stdoutThread);
            interruptQuietly(stderrThread);
            long drainDeadline = System.nanoTime() + OcrLimits.TERMINATION_GRACE.toNanos();
            joinUntil(stdoutThread, drainDeadline);
            joinUntil(stderrThread, drainDeadline);
        } catch (RuntimeException ignored) {
            rememberDescendants(liveProcess);
        }
        drainUnconfirmed = drainAlive(stdoutDrain) || drainAlive(stderrDrain);
        acknowledgeIdle();
    }

    private void cleanupUntil(long deadlineNanos) {
        rememberDescendants(liveProcess);
        if (!anyKnownAlive()) {
            return;
        }
        long now = System.nanoTime();
        long remaining = Math.max(0L, deadlineNanos - now);
        long termDeadline = now + (remaining / 2L);
        signalTracked(false);
        waitAndSweep(termDeadline, false);
        if (anyKnownAlive()) {
            rememberDescendants(liveProcess);
            signalTracked(true);
            waitAndSweep(deadlineNanos, true);
        }
    }

    private void waitAndSweep(long deadlineNanos, boolean forcibly) {
        while (anyKnownAlive() && System.nanoTime() < deadlineNanos) {
            rememberDescendants(liveProcess);
            signalTracked(forcibly);
            waitKnownHandles(Math.min(
                    deadlineNanos,
                    System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(OcrLimits.PROCESS_POLL_MILLIS)));
        }
        waitKnownHandles(deadlineNanos);
    }

    private void rememberDescendants(Process process) {
        Process current = process != null ? process : liveProcess;
        if (current == null) {
            return;
        }
        try {
            ProcessHandle root = current.toHandle();
            liveRoot = root;
            trackedHandles.add(root);
            root.descendants().forEach(trackedHandles::add);
        } catch (RuntimeException ignored) {
            // Snapshot failures stay silent; previously retained handles remain authoritative.
        }
        try {
            current.descendants().forEach(trackedHandles::add);
        } catch (RuntimeException ignored) {
            // Root exit can hide descendants; retained handles are kept independently.
        }
        for (ProcessHandle handle : new ArrayList<>(trackedHandles)) {
            if (!handle.isAlive()) {
                continue;
            }
            try {
                handle.descendants().forEach(trackedHandles::add);
            } catch (RuntimeException ignored) {
                // A retained live child can still expose grandchildren after the root exits.
            }
        }
    }

    private void signalTracked(boolean forcibly) {
        rememberDescendants(liveProcess);
        for (int pass = 0; pass < trackedHandles.size() + 2; pass++) {
            rememberDescendants(liveProcess);
            boolean signaledLeaf = false;
            for (ProcessHandle handle : new ArrayList<>(trackedHandles)) {
                if (!handle.isAlive() || isRootHandle(handle) || hasLiveChild(handle)) {
                    continue;
                }
                signal(handle, forcibly);
                signaledLeaf = true;
            }
            if (!signaledLeaf) {
                break;
            }
        }
        rememberDescendants(liveProcess);
        for (ProcessHandle handle : new ArrayList<>(trackedHandles)) {
            if (!isRootHandle(handle) && handle.isAlive()) {
                signal(handle, forcibly);
            }
        }
        if (liveProcess != null) {
            if (forcibly) {
                liveProcess.destroyForcibly();
            } else {
                liveProcess.destroy();
            }
        } else if (liveRoot != null && liveRoot.isAlive()) {
            signal(liveRoot, forcibly);
        }
    }

    private static boolean hasLiveChild(ProcessHandle handle) {
        try {
            return handle.children().anyMatch(ProcessHandle::isAlive);
        } catch (RuntimeException ignored) {
            return false;
        }
    }

    private boolean isRootHandle(ProcessHandle handle) {
        return liveRoot != null && liveRoot.equals(handle);
    }

    private static void signal(ProcessHandle handle, boolean forcibly) {
        if (forcibly) {
            handle.destroyForcibly();
        } else {
            handle.destroy();
        }
    }

    private boolean confirmIdle() {
        refreshDrainState();
        if (liveProcess == null && trackedHandles.isEmpty() && !drainUnconfirmed) {
            return !unusable;
        }
        if (anyKnownAlive()) {
            cleanupUntil(System.nanoTime() + OcrLimits.TERMINATION_GRACE.toNanos());
        }
        refreshDrainState();
        return acknowledgeIdle();
    }

    private boolean acknowledgeIdle() {
        refreshDrainState();
        if (anyKnownAlive() || drainUnconfirmed) {
            return false;
        }
        liveProcess = null;
        liveRoot = null;
        trackedHandles.clear();
        stdoutDrain = null;
        stderrDrain = null;
        drainUnconfirmed = false;
        return !unusable;
    }

    private void refreshDrainState() {
        drainUnconfirmed = drainsAlive();
    }

    private boolean drainsAlive() {
        return drainAlive(stdoutDrain) || drainAlive(stderrDrain);
    }

    private boolean anyKnownAlive() {
        rememberDescendants(liveProcess);
        if (liveProcess != null && liveProcess.isAlive()) {
            return true;
        }
        if (liveRoot != null && liveRoot.isAlive()) {
            return true;
        }
        for (ProcessHandle handle : trackedHandles) {
            if (handle.isAlive()) {
                return true;
            }
        }
        return false;
    }

    private void waitKnownHandles(long deadlineNanos) {
        while (anyKnownAlive() && System.nanoTime() < deadlineNanos) {
            long leftMillis = TimeUnit.NANOSECONDS.toMillis(Math.max(0L, deadlineNanos - System.nanoTime()));
            if (leftMillis <= 0L) {
                break;
            }
            long slice = Math.min(OcrLimits.PROCESS_POLL_MILLIS, leftMillis);
            if (liveProcess != null && liveProcess.isAlive()) {
                waitQuietly(liveProcess, Duration.ofMillis(slice));
                continue;
            }
            ProcessHandle live = firstLiveHandle();
            if (live == null) {
                break;
            }
            waitHandle(live, Math.min(deadlineNanos, System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(slice)));
        }
        while (anyKnownAlive() && System.nanoTime() < deadlineNanos) {
            boolean waited = false;
            for (ProcessHandle handle : new ArrayList<>(trackedHandles)) {
                if (!handle.isAlive()) {
                    continue;
                }
                waitHandle(handle, Math.min(deadlineNanos, System.nanoTime() + TimeUnit.MILLISECONDS.toNanos(OcrLimits.PROCESS_POLL_MILLIS)));
                waited = true;
            }
            if (!waited) {
                break;
            }
        }
        if (liveProcess != null) {
            Duration left = remainingUntil(deadlineNanos);
            if (!left.isZero() && !left.isNegative()) {
                waitQuietly(liveProcess, left);
            }
        }
    }

    private ProcessHandle firstLiveHandle() {
        if (liveRoot != null && liveRoot.isAlive()) {
            return liveRoot;
        }
        for (ProcessHandle handle : trackedHandles) {
            if (handle.isAlive()) {
                return handle;
            }
        }
        return null;
    }

    private static Duration remainingUntil(long deadlineNanos) {
        long left = deadlineNanos - System.nanoTime();
        if (left <= 0L) {
            return Duration.ZERO;
        }
        return Duration.ofNanos(left);
    }

    private static void waitQuietly(Process process, Duration grace) {
        if (process == null || grace == null || grace.isZero() || grace.isNegative()) {
            return;
        }
        try {
            process.waitFor(Math.max(1L, grace.toMillis()), TimeUnit.MILLISECONDS);
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        }
    }

    private static void waitHandle(ProcessHandle handle, long deadlineNanos) {
        if (handle == null || !handle.isAlive()) {
            return;
        }
        long left = deadlineNanos - System.nanoTime();
        if (left <= 0L) {
            return;
        }
        try {
            handle.onExit().get(left, TimeUnit.NANOSECONDS);
        } catch (TimeoutException | ExecutionException ignored) {
            // Remaining live handles are rechecked by confirmIdle.
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        }
    }

    private static void closeProcessStreams(Process process) {
        if (process == null) {
            return;
        }
        closeQuietly(process.getInputStream());
        closeQuietly(process.getErrorStream());
        closeQuietly(process.getOutputStream());
    }

    private static boolean drainAlive(Thread thread) {
        return thread != null && thread.isAlive();
    }

    private static void joinDrain(Thread thread, OcrTimeBudget budget) {
        if (thread == null) {
            return;
        }
        try {
            thread.join(Math.max(1L, budget.remaining().toMillis()));
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new ParserFailure("PARSE_FAILED");
        }
        if (thread.isAlive()) {
            throw new ParserFailure("TIMEOUT");
        }
    }

    private static void interruptQuietly(Thread thread) {
        if (thread != null && thread.isAlive()) {
            thread.interrupt();
        }
    }

    private static void joinUntil(Thread thread, long deadlineNanos) {
        if (thread == null) {
            return;
        }
        long leftMillis = TimeUnit.NANOSECONDS.toMillis(Math.max(0L, deadlineNanos - System.nanoTime()));
        try {
            thread.join(Math.max(1L, leftMillis));
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
        }
    }

    private Path createPrivateJobDirectory() {
        try {
            Path jobDir = Files.createTempDirectory(tempRoot, "applytrack-ocr-");
            restrictDirectory(jobDir);
            return jobDir;
        } catch (IOException error) {
            throw new ParserFailure("PARSE_FAILED");
        }
    }

    private static void copyBounded(InputStream content, Path inputFile, OcrTimeBudget budget) {
        long total = 0;
        byte[] buffer = new byte[OcrLimits.READ_BUFFER];
        try (OutputStream out = Files.newOutputStream(inputFile)) {
            int read;
            while ((read = content.read(buffer)) != -1) {
                budget.check();
                if (total + read > OcrLimits.MAX_INPUT_BYTES) {
                    throw new ParserFailure("LIMIT_EXCEEDED");
                }
                out.write(buffer, 0, read);
                total += read;
            }
        } catch (ParserFailure failure) {
            throw failure;
        } catch (IOException error) {
            throw new ParserFailure("PARSE_FAILED");
        }
        if (total == 0) {
            throw new ParserFailure("PARSE_FAILED");
        }
    }

    private static void inspectImageMetadata(Path inputFile, String expectedFormat, OcrTimeBudget budget) {
        budget.check();
        byte[] prefix = readPrefix(inputFile);
        requireMagic(expectedFormat, prefix);
        ImageReader reader = null;
        try (ImageInputStream input = ImageIO.createImageInputStream(inputFile.toFile())) {
            if (input == null) {
                throw new ParserFailure("PARSE_FAILED");
            }
            Iterator<ImageReader> readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) {
                throw new ParserFailure("PARSE_FAILED");
            }
            reader = readers.next();
            disposeRemaining(readers);
            requireMatchingFormat(expectedFormat, reader.getFormatName());
            input.seek(0);
            reader.setInput(input, true, true);
            int width = reader.getWidth(0);
            int height = reader.getHeight(0);
            requireOcrDimensions(width, height);
        } catch (ParserFailure failure) {
            throw failure;
        } catch (IOException | RuntimeException error) {
            throw new ParserFailure("PARSE_FAILED");
        } finally {
            if (reader != null) {
                reader.dispose();
            }
        }
        budget.check();
    }

    private static byte[] readPrefix(Path inputFile) {
        try (InputStream input = Files.newInputStream(inputFile)) {
            return input.readNBytes(8);
        } catch (IOException error) {
            throw new ParserFailure("PARSE_FAILED");
        }
    }

    private static void requireMagic(String expectedFormat, byte[] prefix) {
        if ("PNG".equals(expectedFormat) && startsWith(prefix, PNG_SIGNATURE)) {
            return;
        }
        if ("JPEG".equals(expectedFormat) && startsWith(prefix, JPEG_SIGNATURE)) {
            return;
        }
        throw new ParserFailure("UNSUPPORTED_MEDIA");
    }

    private static void requireMatchingFormat(String expectedFormat, String actualFormat) {
        if (actualFormat == null) {
            throw new ParserFailure("PARSE_FAILED");
        }
        String normalized = actualFormat.toUpperCase(Locale.ROOT);
        if (!"PNG".equals(normalized) && !"JPEG".equals(normalized)) {
            throw new ParserFailure("UNSUPPORTED_MEDIA");
        }
        if (!expectedFormat.equals(normalized)) {
            throw new ParserFailure("UNSUPPORTED_MEDIA");
        }
    }

    private static void requireOcrDimensions(int width, int height) {
        if (width <= 0 || height <= 0) {
            throw new ParserFailure("PARSE_FAILED");
        }
        if (width > OcrLimits.MAX_EDGE_PIXELS || height > OcrLimits.MAX_EDGE_PIXELS) {
            throw new ParserFailure("LIMIT_EXCEEDED");
        }
        long pixels = (long) width * (long) height;
        if (pixels > OcrLimits.MAX_PIXELS) {
            throw new ParserFailure("LIMIT_EXCEEDED");
        }
    }

    private static String expectedFormat(String mediaType) {
        if (OcrLimits.PNG_MEDIA.equals(mediaType)) {
            return "PNG";
        }
        if (OcrLimits.JPEG_MEDIA.equals(mediaType)) {
            return "JPEG";
        }
        throw new ParserFailure("UNSUPPORTED_MEDIA");
    }

    private static String decodeStdout(byte[] stdout) {
        String text = decodeUtf8(stdout, true).replace("\r\n", "\n").replace('\r', '\n').replace('\f', '\n');
        if (text.length() > OcrLimits.MAX_TEXT_UTF16) {
            throw new ParserFailure("LIMIT_EXCEEDED");
        }
        return text;
    }

    private static String decodeProbe(byte[] stdout) {
        return decodeUtf8(stdout, false);
    }

    private static String decodeUtf8(byte[] bytes, boolean rejectControls) {
        try {
            String text = StandardCharsets.UTF_8.newDecoder()
                    .onMalformedInput(CodingErrorAction.REPORT)
                    .onUnmappableCharacter(CodingErrorAction.REPORT)
                    .decode(ByteBuffer.wrap(bytes))
                    .toString();
            if (rejectControls) {
                rejectDisallowedControls(text);
            }
            return text;
        } catch (CharacterCodingException error) {
            throw new ParserFailure("PARSE_FAILED");
        }
    }

    private static void rejectDisallowedControls(String text) {
        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);
            if (ch == '\n' || ch == '\r' || ch == '\t' || ch == '\f') {
                continue;
            }
            if (ch < 0x20 || (ch >= 0x7F && ch <= 0x9F)) {
                throw new ParserFailure("PARSE_FAILED");
            }
        }
    }

    static boolean versionExact(String output, String requiredVersion) {
        if (output == null || requiredVersion == null) {
            return false;
        }
        String[] lines = output.split("\\R");
        for (String line : lines) {
            String trimmed = line.trim();
            if (trimmed.equals("tesseract " + requiredVersion)
                    || trimmed.startsWith("tesseract " + requiredVersion + " ")) {
                return true;
            }
        }
        return false;
    }

    static boolean hasRequiredLanguages(String output) {
        if (output == null) {
            return false;
        }
        boolean kor = false;
        boolean eng = false;
        for (String line : output.split("\\R")) {
            String trimmed = line.trim();
            if ("kor".equals(trimmed)) {
                kor = true;
            } else if ("eng".equals(trimmed)) {
                eng = true;
            }
        }
        return kor && eng;
    }

    private static Duration capBudget(Duration budget) {
        if (budget == null) {
            throw new ParserFailure("PARSE_FAILED");
        }
        if (budget.compareTo(OcrLimits.MAX_WALL_BUDGET) > 0) {
            return OcrLimits.MAX_WALL_BUDGET;
        }
        return budget;
    }

    private static void cleanupJob(Path jobDir) {
        if (jobDir == null) {
            return;
        }
        try {
            if (!Files.exists(jobDir)) {
                return;
            }
            Files.walkFileTree(jobDir, new SimpleFileVisitor<>() {
                @Override
                public FileVisitResult visitFile(Path file, BasicFileAttributes attrs) throws IOException {
                    Files.deleteIfExists(file);
                    return FileVisitResult.CONTINUE;
                }

                @Override
                public FileVisitResult postVisitDirectory(Path dir, IOException error) throws IOException {
                    Files.deleteIfExists(dir);
                    return FileVisitResult.CONTINUE;
                }
            });
        } catch (IOException ignored) {
            // Temporary cleanup failures stay unlogged to avoid path details.
        }
    }

    private static void restrictDirectory(Path directory) {
        try {
            Files.setPosixFilePermissions(directory, DIR_PRIVATE);
        } catch (UnsupportedOperationException | IOException ignored) {
            // POSIX modes are applied when the filesystem supports them.
        }
    }

    private static void restrictFile(Path file) {
        try {
            Files.setPosixFilePermissions(file, FILE_PRIVATE);
        } catch (UnsupportedOperationException | IOException ignored) {
            // POSIX modes are applied when the filesystem supports them.
        }
    }

    private static void closeQuietly(InputStream content) {
        closeQuietly((java.io.Closeable) content);
    }

    private static void closeQuietly(java.io.Closeable content) {
        if (content == null) {
            return;
        }
        try {
            content.close();
        } catch (IOException ignored) {
            // Stream close failures stay unlogged to avoid path details.
        }
    }

    private static void disposeRemaining(Iterator<ImageReader> readers) {
        while (readers.hasNext()) {
            readers.next().dispose();
        }
    }

    private static boolean startsWith(byte[] prefix, byte[] expected) {
        if (prefix == null || prefix.length < expected.length) {
            return false;
        }
        for (int i = 0; i < expected.length; i++) {
            if (prefix[i] != expected[i]) {
                return false;
            }
        }
        return true;
    }

    private static Path pathOrNull(String value) {
        if (value == null || value.isBlank()) {
            return null;
        }
        return Path.of(value);
    }

    @FunctionalInterface
    private interface DrainTask {
        void run() throws IOException;
    }

    private record DrainResult(byte[] bytes, boolean overflow) {
    }

    private record NativeOutput(int exitCode, byte[] stdout, boolean stdoutOverflow) {
    }

    private static final class OcrTimeBudget {
        private final long startNanos;
        private final long budgetNanos;

        private OcrTimeBudget(long startNanos, long budgetNanos) {
            this.startNanos = startNanos;
            this.budgetNanos = budgetNanos;
        }

        static OcrTimeBudget start(Duration budget) {
            if (budget == null) {
                throw new ParserFailure("PARSE_FAILED");
            }
            long nanos;
            try {
                nanos = budget.toNanos();
            } catch (ArithmeticException overflow) {
                nanos = Long.MAX_VALUE;
            }
            if (nanos <= 0L) {
                throw new ParserFailure("TIMEOUT");
            }
            return new OcrTimeBudget(System.nanoTime(), nanos);
        }

        void check() {
            if (System.nanoTime() - startNanos >= budgetNanos) {
                throw new ParserFailure("TIMEOUT");
            }
        }

        Duration remaining() {
            long left = budgetNanos - (System.nanoTime() - startNanos);
            if (left <= 0L) {
                throw new ParserFailure("TIMEOUT");
            }
            return Duration.ofNanos(left);
        }
    }
}
