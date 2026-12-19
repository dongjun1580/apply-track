# Checkpoint: documents

- Updated (UTC): 2026-12-19T20:40:35Z
- Work item: F06
- Branch: feature/posting-review
- Worktree: H:/apply-track-ui
- Existing commit before this checkpoint: 02fd579

## Progress

공고 입력·후보 확인·직접 편집 화면과 CSRF 세션 중계 구현. 로그인 준비·실패·로그인 사용자 표시.

## Validation

응답 검증 Node 테스트 3건 통과, lint/typecheck/build 성공. 마지막 날짜 유효성 보강 후 테스트/lint/typecheck 재통과. 실제 외부 조회·브라우저 미검증.

## Running commands / sessions

None

## Blockers

None

## Next action

통합 브랜치에서 API HTTP/화면 검증. 저장 기능과 로그아웃 화면은 후속

## Changes before this checkpoint write

-  M frontend/src/app/page.tsx
- ?? docs/checkpoints/documents.md
- ?? frontend/src/app/api/auth/[action]/route.ts
- ?? frontend/src/app/api/job-extractions/route.ts
- ?? frontend/src/app/applications/new/page.tsx
- ?? frontend/src/app/applications/new/posting-review.tsx
- ?? frontend/src/lib/backend-proxy.ts
- ?? frontend/src/lib/extraction-response.ts
- ?? frontend/tests/extraction-response.test.mjs
