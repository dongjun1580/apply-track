최종 통합(2026-12-22): feature/capture-history/PR19에서 root 검토·보완 후 전체backend308/bootJar, frontend182/lint/typecheck/build, HTTP300+health/HTML 통과. 실제 브라우저 조작은 미검증. 담당 worktree는 중간 스냅샷이며 최종 구현은 통합 분기를 따른다. 모든 작업/CLI/프로젝트 컨테이너 중단, 볼륨/worktree 보존.

# Checkpoint: history-api

- Updated (UTC): 2026-12-22T00:20:00Z
- Work item: 캡처 OCR 이력 조회 API (백엔드)
- Branch: 조회하지 않음 (git 미실행)
- Worktree: H:/apply-track-history-api
- Existing commit before this checkpoint: 조회하지 않음

## Progress

읽기 전용 `GET /api/applications/{applicationId}/preparation/capture-history`를 기존 캡처 추출 포트에 메서드만 추가했다. 기본 page 0/size 20, 최대 size 100, ASCII 정수만 허용하고 알 수 없는 값·빈 값·중복 쿼리는 400이다. 응답은 `items,page,size,totalElements,totalPages`이고 항목은 `captureId,position,file,sourceHidden,createdAt`이다.

서비스는 소유자이면서 휴지통이 아닌 지원만 통과시키고, 그 외는 404다. 지원 완료·엔진 비가용·숨긴 캡처는 조회된다. SQL은 같은 소유자/지원/파일의 `QUESTION_CAPTURE`가 하나 이상인 캡처를 `EXISTS`로 한 번씩만 고르며 `capture.created_at DESC, id ASC`다. 파일 메타데이터만 투영하고 `extracted_text`와 작업 수는 넣지 않는다. 기존 생성자 시그니처와 기존 컨트롤러 라우트 본문은 바꾸지 않았다. `ExtractionRequestSizeFilter`가 `capture-history`에도 `Cache-Control: private, no-store`를 붙인다.

## Validation

미검증. 컴파일, 단위/PG 통합, MockMvc, bootJar, git, Docker, 네트워크를 실행하지 않았다. 미검증 상태를 완료로 쓰지 않는다.

## Running commands / sessions

None

## Blockers

None

## Next action

루트가 실제 PostgreSQL과 MockMvc로 이력 정렬/페이지/중복 제거, 숨김·지원 완료·휴지통·타인, 쿼리 400, private/no-store, 읽기 전용 stamp를 검증한다. 프론트·마이그레이션·배포는 이 범위가 아니다.

## Changed files

- backend/src/main/java/com/applytrack/extraction/application/CaptureHistoryItem.java
- backend/src/main/java/com/applytrack/extraction/application/CaptureHistoryPage.java
- backend/src/main/java/com/applytrack/extraction/application/CaptureExtractionOperations.java
- backend/src/main/java/com/applytrack/extraction/application/CaptureExtractionStore.java
- backend/src/main/java/com/applytrack/extraction/application/CaptureExtractionService.java
- backend/src/main/java/com/applytrack/extraction/adapter/persistence/JdbcCaptureExtractionStore.java
- backend/src/main/java/com/applytrack/extraction/adapter/web/CaptureExtractionQueryParser.java
- backend/src/main/java/com/applytrack/extraction/adapter/web/CaptureExtractionController.java
- backend/src/main/java/com/applytrack/extraction/adapter/web/ExtractionRequestSizeFilter.java
- backend/src/test/java/com/applytrack/extraction/adapter/CaptureExtractionQueryParserTests.java
- backend/src/test/java/com/applytrack/extraction/adapter/CaptureHistoryHttpTests.java
- docs/checkpoints/history-api.md
