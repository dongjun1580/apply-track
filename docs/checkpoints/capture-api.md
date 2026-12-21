통합 검증 갱신 (2026-12-21): 담당 CLI는 종료됐고 최종 구현은 feature/capture-ocr 및 PR #18을 따른다. 통합 백엔드306건/bootJar·프론트179건/lint/typecheck/build·HTTP277조건과 health/HTML을 통과했다. 실제 native3건과 가짜 CLI13건을 구분하며 최종 결과는 ../capture-ocr-validation.md에 기록했다. 모든 프로젝트 컨테이너는 중단했고 볼륨/worktree를 보존했다. 아래 담당 초안 당시 미검증/다음 단계 기록보다 이 통합 결과를 우선한다.

# Checkpoint: capture-api

- Updated (UTC): 2026-12-21T08:20:00Z
- Work item: F07 캡처 OCR API/DB/공유 worker
- Branch: (git 조회 생략, 사용자 지시)
- Worktree: H:/apply-track-capture-api
- Existing commit before this checkpoint: 조회하지 않음

## Progress

V15로 `content_extraction`을 문서/캡처 XOR로 확장했다. `CaptureOcrProvider` 포트를 고정했고 운영 fallback 빈은 두지 않았다. 캡처 전용 DTO/서비스/컨트롤러와 공유 worker 분기를 추가했다. 문서 GET/preview/review는 `DOCUMENT_TEXT`만 반환한다. 준비 GET의 `automaticExtractionAvailable`는 실제 provider `available()`과 extraction enabled를 함께 본다. 가짜 provider는 캡처 테스트에만 `@Import`한다. 빌드/테스트/git/docker는 실행하지 않았다.

소유자 미종료 3 카운트는 기존처럼 `content_extraction` 전체 QUEUED/RUNNING을 센다. 캡처 예약은 지원 행을 잠근 뒤 소유자 행을 잠가 문서 작업과 한도를 직렬화한다.

## Validation

문서·코드 작성만 수행. 컴파일·단위/PG 통합·HTTP 검증은 루트 대기. 미검증 상태를 완료로 쓰지 않는다.

## Running commands / sessions

None

## Blockers

운영 `CaptureOcrProvider` 어댑터는 다른 담당/루트 통합 대상이다. 어댑터가 없으면 새 캡처 예약은 503, capability는 false다.

## Next action

루트가 어댑터 통합 후 백엔드 컴파일·기존 문서 추출 회귀·새 캡처 PG/HTTP 테스트를 실행한다.

## Changed files

- backend/src/main/resources/db/migration/V15__extend_extractions_for_capture_ocr.sql
- backend/src/main/java/com/applytrack/extraction/application/parser/CaptureOcrProvider.java
- backend/src/main/java/com/applytrack/extraction/application/parser/UnavailableCaptureOcrProvider.java
- backend/src/main/java/com/applytrack/extraction/domain/CaptureOcrLimits.java
- backend/src/main/java/com/applytrack/extraction/domain/ExtractionFailureCodes.java
- backend/src/main/java/com/applytrack/extraction/domain/ExtractionWarnings.java
- backend/src/main/java/com/applytrack/extraction/domain/ExtractionFingerprints.java
- backend/src/main/java/com/applytrack/extraction/application/*Capture*
- backend/src/main/java/com/applytrack/extraction/application/ClaimedJob.java
- backend/src/main/java/com/applytrack/extraction/application/ExtractionFailure.java
- backend/src/main/java/com/applytrack/extraction/application/ExtractionService.java
- backend/src/main/java/com/applytrack/extraction/application/ExtractionWorkerService.java
- backend/src/main/java/com/applytrack/extraction/adapter/persistence/JdbcExtractionStore.java
- backend/src/main/java/com/applytrack/extraction/adapter/persistence/JdbcCaptureExtractionStore.java
- backend/src/main/java/com/applytrack/extraction/adapter/persistence/LocalCaptureImageProbe.java
- backend/src/main/java/com/applytrack/extraction/adapter/web/CaptureExtraction*.java
- backend/src/main/java/com/applytrack/extraction/adapter/web/DocumentTextExtractionConfiguration.java
- backend/src/main/java/com/applytrack/extraction/adapter/web/ExtractionRequestSizeFilter.java
- backend/src/main/java/com/applytrack/preparation/application/PreparationService.java
- backend/src/main/java/com/applytrack/preparation/adapter/web/PreparationConfiguration.java
- backend/src/test/java/com/applytrack/extraction/adapter/FakeCaptureOcrProvider*.java
- backend/src/test/java/com/applytrack/extraction/adapter/CaptureExtraction*.java
- backend/src/test/java/com/applytrack/extraction/domain/ExtractionDomainTests.java
- docs/checkpoints/capture-api.md
