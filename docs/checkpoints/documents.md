# Checkpoint: documents

- Updated (UTC): 2026-12-19T21:06:40Z
- Work item: F01
- Branch: feature/application-storage-ui
- Worktree: H:/apply-track-storage-ui
- Existing commit before this checkpoint: cb2fb31

## Progress

지원 저장·목록·상세와 BFF, 재시도 키 유지 구현 완료.

## Validation

Node테스트7건·lint·typecheck·build통과. 마지막 날짜표시 Asia/Seoul 변환 보완은 통합typecheck에서확인필요. 실제브라우저/인증연동미실행.

## Running commands / sessions

None

## Blockers

None

## Next action

통합담당이 API와연결해실제저장/조회검증

## Changes before this checkpoint write

-  M docs/checkpoints/documents.md
-  M frontend/src/app/applications/application-view.tsx
-  M frontend/src/app/applications/new/page.tsx
-  M frontend/src/app/applications/new/posting-review.tsx
- ?? frontend/src/lib/save-attempt.ts
- ?? frontend/tests/save-attempt.test.mjs
