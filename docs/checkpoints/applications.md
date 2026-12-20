# Checkpoint: applications

- Updated (UTC): 2026-12-20T20:18:16Z
- Work item: F01/F02 목록 조회 필터·정렬
- Branch: feature/application-list-filters
- Worktree: H:/apply-track
- Existing commit before this checkpoint: ebbc531

## Progress

지원 내용/상태는 변경하지 않는 목록 읽기 확장. API기본ALL/NEWEST, UI기본PREPARING/DEADLINE. Clock단일시각·KST 필터와 DB정렬/개수/페이지, 요약 projection. 프론트 URL조건과 재시도/갱신·마감 표시 연결. 최종은 feature/application-list-filters 기준.

## Validation

통합 backend197/frontend96/build/HTTP127조건 통과. 실제 PG의 마감 경계/offset/휴지통/소유자/전역페이지를 확인. 기본 DB13테이블0, 서비스중단. 실제 브라우저 조작 미검증.

## Running commands / sessions

None

## Blockers

None

## Next action

일반 수정·휴지통/복구와 기존 공고/초안/확정본/제출본 보존 계약부터 정리.

## Changes before this checkpoint write

-  M README.md
-  M docs/api-contract.md
-  M docs/checkpoints/integration.md
-  M docs/development.md
-  M docs/implementation-map.md
-  M docs/project-context.md
