package com.applytrack.extraction.adapter.ocr;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFilePermission;
import java.util.EnumSet;
import java.util.Set;

final class FakeTesseractCli {
    private final Path directory;
    private final Path executable;
    private final Path dataPath;

    private FakeTesseractCli(Path directory, Path executable, Path dataPath) {
        this.directory = directory;
        this.executable = executable;
        this.dataPath = dataPath;
    }

    static FakeTesseractCli create(Path parent) throws IOException {
        Path directory = Files.createTempDirectory(parent, "fake-tesseract-");
        Path executable = directory.resolve("tesseract");
        Path dataPath = directory.resolve("tessdata");
        Files.createDirectories(dataPath);
        Files.writeString(executable, script(), StandardCharsets.UTF_8);
        Set<PosixFilePermission> execute = EnumSet.of(
                PosixFilePermission.OWNER_READ,
                PosixFilePermission.OWNER_WRITE,
                PosixFilePermission.OWNER_EXECUTE);
        Files.setPosixFilePermissions(executable, execute);
        FakeTesseractCli cli = new FakeTesseractCli(directory, executable.toAbsolutePath(), dataPath.toAbsolutePath());
        cli.version("tesseract 5.5.6");
        cli.languages("eng", "kor");
        cli.stdout("synthetic ocr text");
        return cli;
    }

    Path executable() {
        return executable;
    }

    Path dataPath() {
        return dataPath;
    }

    Path directory() {
        return directory;
    }

    void version(String text) throws IOException {
        Files.writeString(directory.resolve("version.txt"), text + "\n", StandardCharsets.UTF_8);
    }

    void languages(String... langs) throws IOException {
        StringBuilder out = new StringBuilder("List of available languages in \"fake\" (")
                .append(langs.length)
                .append("):\n");
        for (String lang : langs) {
            out.append(lang).append('\n');
        }
        Files.writeString(directory.resolve("langs.txt"), out.toString(), StandardCharsets.UTF_8);
    }

    void stdout(String text) throws IOException {
        Files.writeString(directory.resolve("stdout.txt"), text, StandardCharsets.UTF_8);
        Files.deleteIfExists(directory.resolve("stdout.bin"));
    }

    void stdoutBytes(byte[] bytes) throws IOException {
        Files.write(directory.resolve("stdout.bin"), bytes);
    }

    void stderr(String text) throws IOException {
        Files.writeString(directory.resolve("stderr.txt"), text, StandardCharsets.UTF_8);
    }

    void sleepSeconds(int seconds) throws IOException {
        Files.writeString(directory.resolve("sleep.txt"), Integer.toString(seconds), StandardCharsets.US_ASCII);
    }

    void clearSleep() throws IOException {
        Files.deleteIfExists(directory.resolve("sleep.txt"));
        Files.deleteIfExists(directory.resolve("child-sleep.txt"));
        Files.deleteIfExists(directory.resolve("child.pid"));
        Files.deleteIfExists(directory.resolve("grandchild.pid"));
        Files.deleteIfExists(directory.resolve("parent.pid"));
    }

    void spawnChildSleep(int seconds) throws IOException {
        Files.writeString(directory.resolve("child-sleep.txt"), Integer.toString(seconds), StandardCharsets.US_ASCII);
    }

    void exitCode(int code) throws IOException {
        Files.writeString(directory.resolve("exit.txt"), Integer.toString(code), StandardCharsets.US_ASCII);
    }

    void probeSleepSeconds(int seconds) throws IOException {
        Files.writeString(directory.resolve("probe-sleep.txt"), Integer.toString(seconds), StandardCharsets.US_ASCII);
    }

    String lastArgs() throws IOException {
        Path file = directory.resolve("last-args.txt");
        return Files.exists(file) ? Files.readString(file, StandardCharsets.UTF_8) : "";
    }

    String lastOmp() throws IOException {
        Path file = directory.resolve("last-omp.txt");
        return Files.exists(file) ? Files.readString(file, StandardCharsets.UTF_8).trim() : "";
    }

    int versionProbeCount() throws IOException {
        Path file = directory.resolve("version-count.txt");
        if (!Files.exists(file)) {
            return 0;
        }
        return Files.readAllLines(file, StandardCharsets.UTF_8).size();
    }

    Long childPid() throws IOException {
        return readPid("child.pid");
    }

    Long grandchildPid() throws IOException {
        return readPid("grandchild.pid");
    }

    Long parentPid() throws IOException {
        return readPid("parent.pid");
    }

    private Long readPid(String name) throws IOException {
        Path file = directory.resolve(name);
        if (!Files.exists(file)) {
            return null;
        }
        String value = Files.readString(file, StandardCharsets.US_ASCII).trim();
        return value.isEmpty() ? null : Long.parseLong(value);
    }

    private static String script() {
        return """
                #!/bin/sh
                DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
                printf '%s\\n' "$@" > "$DIR/last-args.txt"
                printf '%s\\n' "${OMP_THREAD_LIMIT-}" > "$DIR/last-omp.txt"
                if [ "$1" = "--version" ]; then
                  printf 'probe\\n' >> "$DIR/version-count.txt"
                  if [ -f "$DIR/probe-sleep.txt" ]; then
                    sleep "$(cat "$DIR/probe-sleep.txt")"
                  fi
                  cat "$DIR/version.txt"
                  exit 0
                fi
                if [ "$1" = "--list-langs" ]; then
                  cat "$DIR/langs.txt"
                  exit 0
                fi
                printf '%s\\n' "$$" > "$DIR/parent.pid"
                if [ -f "$DIR/child-sleep.txt" ]; then
                  (
                    trap '' TERM
                    trap '' INT
                    limit=$(cat "$DIR/child-sleep.txt")
                    elapsed=0
                    while [ "$elapsed" -lt "$limit" ]; do
                      sleep 1 &
                      printf '%s\\n' "$!" > "$DIR/grandchild.pid"
                      wait
                      elapsed=$((elapsed + 1))
                    done
                  ) &
                  printf '%s\\n' "$!" > "$DIR/child.pid"
                fi
                if [ -f "$DIR/sleep.txt" ]; then
                  sleep "$(cat "$DIR/sleep.txt")"
                fi
                if [ -f "$DIR/stderr.txt" ]; then
                  cat "$DIR/stderr.txt" >&2
                fi
                if [ -f "$DIR/stdout.bin" ]; then
                  cat "$DIR/stdout.bin"
                elif [ -f "$DIR/stdout.txt" ]; then
                  cat "$DIR/stdout.txt"
                fi
                if [ -f "$DIR/exit.txt" ]; then
                  exit "$(cat "$DIR/exit.txt")"
                fi
                exit 0
                """;
    }
}
