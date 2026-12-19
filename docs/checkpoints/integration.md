# Checkpoint: integration

- Updated (UTC): 2026-12-19T00:55:41Z
- Work item: F01
- Branch: feature/application-domain
- Worktree: H:/apply-track
- Existing commit before this checkpoint: e0be05c

## Progress

Google 계정 로그인 선택을 기록하고 로그인/Gmail 권한 분리·내부 소유자 연결 계약을 작성했다. 사이트는 아직 미정.

## Validation

Google OIDC·Spring Security 공식 문서와 계약 대조. 인증 코드·실제 로그인·DB 매핑 검증 미실행. 앱 코드 변경 없음.

## Running commands / sessions

없음. 기존 프로젝트 컨테이너는 중지 상태.

## Blockers

첫 공고 사이트/실제 주소 응답 대기. 실제 Google 검증에는 OAuth 클라이언트 설정 필요.

## Next action

Google 로그인과 내부 이용자 영속 연결을 구현하고, 사용자에게서 받은 사이트/공고 주소로 추출 범위 확정

## Changes before this checkpoint write

-  M docs/api-contract.md
-  M docs/project-context.md
- ?? docs/authentication.md
