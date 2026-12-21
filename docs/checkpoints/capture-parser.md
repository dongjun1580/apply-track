# Checkpoint: capture-parser

- Updated (UTC): 2026-12-21T08:20:00Z
- Work item: F07 native OCR adapter (`LocalCaptureOcrProvider`) process-tree cleanup fix
- Branch: not inspected (task forbids git)
- Worktree: H:/apply-track-capture-parser
- Existing commit before this checkpoint: not inspected (task forbids git)

## Progress

Root review: `process.descendants()` after the root exits can miss a still-living child. Adapter now retains `ProcessHandle`s while the process runs (25ms wait slices), snapshots again before destroy, kills retained descendants bottom-up, and waits/kills each retained handle even if the root already exited. `confirmIdle` includes those handles and does not clear `liveProcess`/tracked handles until every known handle is dead; unconfirmed death marks the provider permanently unavailable. Process streams close in `finally` before drain joins. Wall budget stays 30s; cleanup grace stays a separate bounded 1s. Fake timeout now uses a TERM-exiting parent and a TERM-ignoring child, records PIDs, and asserts the retained descendant is dead. API port/shared files were not changed.

## Validation

Not run. Task forbids git/build/tests/docker. Native Tesseract OCR, container smoke, and fake-executable unit tests are unverified. Do not treat this as a pass.

## Running commands / sessions

None

## Blockers

This worktree still lacks `CaptureOcrProvider.java`; compile requires integrating the API worker port first.

## Next action

Root integrates the port, then runs `LocalCaptureOcrProviderTests` in the Linux backend container and a later native 5.5.6 smoke separately.

## Changes before this checkpoint write

- ?? backend/src/main/java/com/applytrack/extraction/adapter/ocr/LocalCaptureOcrProvider.java
- ?? backend/src/main/java/com/applytrack/extraction/adapter/ocr/OcrLimits.java
- ?? backend/src/test/java/com/applytrack/extraction/adapter/ocr/FakeTesseractCli.java
- ?? backend/src/test/java/com/applytrack/extraction/adapter/ocr/LocalCaptureOcrProviderTests.java
- ?? docs/checkpoints/capture-parser.md
