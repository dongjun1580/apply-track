# Checkpoint: applications

- Updated (UTC): 2026-12-19T21:05:15Z
- Work item: F01
- Branch: feature/application-api
- Worktree: H:/apply-track-application-api
- Existing commit before this checkpoint: 5e7f76c

## Progress

지원 저장/조회 포트·유스케이스·JPA 어댑터·HTTP 구현. 동일 요청 재전송 및 소유권 제한 포함.

## Validation

입력 테스트2건 작성. compileJava 진행 중. 실제 DB 검증 대기.

## Running commands / sessions

Gradle compileJava session97271 의존성 다운로드

## Blockers

None

## Next action

컴파일 결과 확인 후 실제 DB·HTTP 검증

## Changes before this checkpoint write

- ?? backend/src/main/java/com/applytrack/applications/adapter/persistence/ApplicationEntity.java
- ?? backend/src/main/java/com/applytrack/applications/adapter/persistence/ApplicationRepository.java
- ?? backend/src/main/java/com/applytrack/applications/adapter/persistence/JpaApplicationStore.java
- ?? backend/src/main/java/com/applytrack/applications/adapter/web/ApplicationConfiguration.java
- ?? backend/src/main/java/com/applytrack/applications/adapter/web/ApplicationController.java
- ?? backend/src/main/java/com/applytrack/applications/application/ApplicationFailure.java
- ?? backend/src/main/java/com/applytrack/applications/application/ApplicationInput.java
- ?? backend/src/main/java/com/applytrack/applications/application/ApplicationOperations.java
- ?? backend/src/main/java/com/applytrack/applications/application/ApplicationService.java
- ?? backend/src/main/java/com/applytrack/applications/application/ApplicationStore.java
- ?? backend/src/main/java/com/applytrack/applications/application/ApplicationView.java
- ?? backend/src/main/java/com/applytrack/auth/application/port/in/CurrentUser.java
- ?? backend/src/test/java/com/applytrack/applications/application/ApplicationInputTests.java
