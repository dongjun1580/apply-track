# Checkpoint: mail-tracking

- Updated (UTC): 2026-12-19T20:39:57Z
- Work item: AUTH
- Branch: feature/google-login
- Worktree: H:/apply-track-auth
- Existing commit before this checkpoint: 02fd579

## Progress

선택적 Google OIDC·CSRF·상태/세션·로그아웃 기반 구현. 내부 UUID 영속 매핑은 미구현, 더미 사용자/빈 포트 없음.

## Validation

별도 Compose 프로젝트에서 보안 MockMvc 테스트 3건 및 bootJar 성공. Google 실제 로그인·DB 매핑 미검증.

## Running commands / sessions

None

## Blockers

None

## Next action

통합 후 실제 OAuth 설정으로 브라우저 검증, 내부 이용자 UUID 영속 연결 구현

## Changes before this checkpoint write

-  M backend/build.gradle
-  M backend/src/main/resources/application.properties
- ?? backend/src/main/java/com/applytrack/auth/adapter/web/AuthenticationConfiguration.java
- ?? backend/src/main/java/com/applytrack/auth/adapter/web/AuthenticationController.java
- ?? backend/src/test/java/com/applytrack/auth/adapter/web/AuthenticationSecurityTests.java
- ?? docs/checkpoints/mail-tracking.md
