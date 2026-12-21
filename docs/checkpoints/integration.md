# Checkpoint: integration

- Updated (UTC): 2026-12-21T08:10:04Z
- Work item: F07 전체 회귀 검증 및 보완
- Branch: feature/capture-ocr
- Worktree: H:/apply-track
- Existing commit before this checkpoint: cb4af91

## Progress

실제 OCR 결합3건 포함 focused23통과. 전체 회귀 중 새 캡처 지문 단위검사1실패 발견: 종류 접두어 누락을 캡처 지문에만 추가해 보완, 기존 문서 지문 유지. 개행/제어문자·엄격UUID·혼합동시quota 테스트 보완.

## Validation

전체 회귀는 실행 중이며 완료/통과로 기록하지 않음. 보완분은 다음 전체 재실행 대상.

## Running commands / sessions

전체 백엔드 test/bootJar 13110

## Blockers

None

## Next action

전체 결과 수집 후 수정본 전체 test/bootJar 재실행, 서비스 HTTP 검증.

## Changes before this checkpoint write

-  M backend/src/main/java/com/applytrack/extraction/adapter/ocr/LocalCaptureOcrProvider.java
-  M backend/src/main/java/com/applytrack/extraction/adapter/ocr/OcrLimits.java
-  M backend/src/main/java/com/applytrack/extraction/adapter/web/CaptureExtractionQueryParser.java
-  M backend/src/main/java/com/applytrack/extraction/domain/ExtractionFingerprints.java
-  M backend/src/test/java/com/applytrack/extraction/adapter/CaptureExtractionPersistenceTests.java
-  M backend/src/test/java/com/applytrack/extraction/adapter/CaptureExtractionQueryParserTests.java
-  M backend/src/test/java/com/applytrack/extraction/adapter/ocr/LocalCaptureOcrProviderTests.java
