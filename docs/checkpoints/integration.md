# Checkpoint: integration

- Updated (UTC): 2026-12-22T00:31:52Z
- Work item: F07 판독 이력 통합 회귀 검사
- Branch: feature/capture-history
- Worktree: H:/apply-track
- Existing commit before this checkpoint: 49a421e

## Progress

API/UI통합. Cursor UI 지연으로 별도구현담당 전환 후 루트에서 UTF8 제품문구·정확다운로드경로·실패/로딩/인증상태 보완. AI계약 reviewed804c8a0 별도보관. 기존OCR 테스트2건 flaky 확인해 Docker내장init·단일손자/원자PID·3초 timeout하네스 교정.

## Validation

첫전체308 중 기존OCR2실패/신규이력통과, 최종전체96396 진행. front183 예상 node통과 및 lint/typecheck/build16704 진행. 임의기대값/종료단언 완화하지 않음.

## Running commands / sessions

backend96396/frontend16704/db

## Blockers

None

## Next action

최종backend/front결과 확인, 실제이력HTTP/기존회귀, 코드PR·AI설계PR 분리 저장 후 중단.

## Changes before this checkpoint write

-  M backend/src/test/java/com/applytrack/extraction/adapter/CaptureHistoryHttpTests.java
-  M backend/src/test/java/com/applytrack/extraction/adapter/ocr/FakeTesseractCli.java
-  M backend/src/test/java/com/applytrack/extraction/adapter/ocr/LocalCaptureOcrProviderTests.java
-  M compose.yaml
-  M docs/development.md
-  M frontend/src/app/applications/[id]/preparation/capture-ocr-panel.tsx
-  M frontend/src/app/applications/[id]/preparation/page.tsx
-  M frontend/src/app/applications/application-view.tsx
-  M frontend/tests/capture-history.test.mjs
-  M scripts/check-capture-history-http.py
