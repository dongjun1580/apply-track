# Checkpoint: integration

- Updated (UTC): 2026-12-21T08:04:57Z
- Work item: F07 캡처 OCR 결합 검증
- Branch: feature/capture-ocr
- Worktree: H:/apply-track
- Existing commit before this checkpoint: 7a355ce

## Progress

전체 구현 통합, 생성자 주입 수정, 실제 native flow 테스트 추가. 이미지/한국어영어 CLI smoke와 별도 V14→V15 이력보존/유일/XOR/FK 검증 통과. 준비 가용성 조회가 진행 중 OCR에 대기하지 않도록 캐시 fast path 보완.

## Validation

프론트179/lint/typecheck/build 통과. 어댑터 가짜CLI11 통과. 첫 백엔드 통합10실패는 주입생성자 오류, 수정본 focused 실행중. 전체 백엔드/HTTP 아직 미완료.

## Running commands / sessions

백엔드 focused 26749 실행 중

## Blockers

None

## Next action

focused 결과 검토 및 전체 회귀/bootJar, 실제 서비스 HTTP 검증.

## Changes before this checkpoint write

-  M backend/build.gradle
-  M backend/src/main/java/com/applytrack/extraction/adapter/ocr/LocalCaptureOcrProvider.java
-  M backend/src/test/java/com/applytrack/extraction/adapter/CaptureOcrNativeFlowTests.java
-  M backend/src/test/java/com/applytrack/extraction/adapter/ocr/LocalCaptureOcrProviderTests.java
