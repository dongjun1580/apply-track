# Checkpoint: integration

- Updated (UTC): 2026-12-20T20:08:13Z
- Work item: F01/F02 지원 목록 마감 정렬·필터
- Branch: feature/application-list-filters
- Worktree: H:/apply-track
- Existing commit before this checkpoint: 0378086

## Progress

기존 합의(준비 중 마감 가까운 순/지원 완료 별도 조회)를 확인하고 feature/application-list-filters 분기. 공통 쿼리/URL/마감 계산 계약 저장 후 Cursor3담당 API·Grok UI·문서 초안 병렬 위임. 스키마/의존성 변경 없음.

## Validation

새 구현 미검증. 이전 기준 backend179/frontend82/HTTP101. 기본 화면 PREPARING/DEADLINE과 기존 API ALL/NEWEST 호환을 구분했다.

## Running commands / sessions

Cursor56521(API),16767(UI),31888(문서)

## Blockers

None

## Next action

결과 diff 검토·통합, 실제 PG 시간경계/전역페이지 및 Node/BFF 검사, HTTP/인수인계/PR 저장.

## Changes before this checkpoint write

- No uncommitted changes at the time of capture.
