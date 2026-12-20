# Checkpoint: integration

- Updated (UTC): 2026-12-20T20:13:07Z
- Work item: F01/F02 목록 정렬·필터 통합
- Branch: feature/application-list-filters
- Worktree: H:/apply-track
- Existing commit before this checkpoint: 7880635

## Progress

Cursor API와 문서 초안을 검토·통합했다. DB 요약 컬럼 projection, 동일 요청 시각/KST 필터, 전역 정렬·개수·페이지 구현. 프론트는 검토 후 정수 쿼리의 긴 선행0 호환 차이 보완을 Cursor에 재위임했다.

## Validation

새 백엔드 전체 test/bootJar 실행 중(40312). 화면/HTTP는 아직 미검증. 빈 테스트 클래스1개를 제거하고 API 정렬/필터 조건을 계약과 대조했다. 스키마/의존성 변경 없음.

## Running commands / sessions

backend40312, Cursor UI검토42261; DB healthy

## Blockers

None

## Next action

UI 후속 결과 통합 후 frontend 검사와 HTTP 재검증, 문서 실제 결과 갱신.

## Changes before this checkpoint write

- No uncommitted changes at the time of capture.
