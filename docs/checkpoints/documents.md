# Checkpoint: documents

- Updated (UTC): 2026-12-19T20:41:47Z
- Work item: F06
- Branch: feature/posting-review
- Worktree: H:/apply-track-ui
- Existing commit before this checkpoint: 381136e

## Progress

로그인 사용자 로그아웃 버튼·CSRF POST 중계와 204 Set-Cookie 전달 추가. 입력 내용 유지.

## Validation

lint/typecheck 통과. 실제 Google 로그인/로그아웃 브라우저 미검증.

## Running commands / sessions

None

## Blockers

None

## Next action

통합 HTTP 검증 및 저장 흐름 후속

## Changes before this checkpoint write

-  M frontend/src/app/api/auth/[action]/route.ts
-  M frontend/src/app/applications/new/posting-review.tsx
-  M frontend/src/lib/backend-proxy.ts
