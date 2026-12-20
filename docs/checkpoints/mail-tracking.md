# Checkpoint: mail-tracking

- Updated (UTC): 2026-12-19T21:08:33Z
- Work item: auth
- Branch: feature/account-link
- Worktree: H:/apply-track-account-link
- Existing commit before this checkpoint: f3aba75

## Progress

Google 내부 UUID 영속 연결, 순수 입력/출력 포트와 서비스, 신뢰된 OIDC principal·CurrentUser·세션 UUID 구현.

## Validation

분리 PostgreSQL 동시 최초 로그인1건과 보안4건 총5건 실패0 및 bootJar 성공. 실제 Google 로그인 미검증. 명시적 격리 설정은 통합검사에서 재확인.

## Running commands / sessions

None

## Blockers

None

## Next action

통합 담당에게 f3aba75까지 전달. 실제 OAuth 설정 후 로그인 검증

## Changes before this checkpoint write

- No uncommitted changes at the time of capture.
