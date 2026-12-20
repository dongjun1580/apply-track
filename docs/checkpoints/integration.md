# Checkpoint: integration

- Updated (UTC): 2026-12-20T20:18:16Z
- Work item: F01/F02 지원 목록 정렬·필터 완료
- Branch: feature/application-list-filters
- Worktree: H:/apply-track
- Existing commit before this checkpoint: ebbc531

## Progress

Cursor API·Grok UI·문서 초안과 UI 추가 리뷰를 검토/통합했다. 마감 정렬·상태/마감 필터·URL 보존·공통 오늘/임박/마감됨 표시·시간 경과 갱신을 구현했다. 스키마/의존성 변경 없이 DB 요약 projection으로 페이지를 조회한다.

## Validation

backend197 실패/오류/스킵0 및 bootJar; frontend96/lint/typecheck/build; HTTP127조건 및 health/HTML 통과. 실제 PG KST/offset/동률/전역페이지·개수·소유자/휴지통 검증. DB V1~V11 success 및 관련13테이블0. 실제 Google/사람인/브라우저 필터·자동갱신 조작 미검증. 모든 CLI/검사 종료, compose중단/볼륨보존.

## Running commands / sessions

None

## Blockers

None

## Next action

초안 PR 검토. 다음 키 없는 작업은 지원 일반 수정·휴지통/복구 계약과 이력 보존 구현. 키 준비 시 실제 연동/브라우저 검증.

## Changes before this checkpoint write

-  M README.md
-  M docs/api-contract.md
-  M docs/development.md
-  M docs/implementation-map.md
-  M docs/project-context.md
