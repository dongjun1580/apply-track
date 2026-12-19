# Checkpoint: integration

- Updated (UTC): 2026-12-19T00:36:40Z
- Work item: F01/F02
- Branch: feature/application-domain
- Worktree: H:/apply-track
- Existing commit before this checkpoint: bd25e02

## Progress

지원 상태·휴지통·마감일 도메인 규칙과 테스트 구현. 컨테이너 도메인 테스트·bootJar 성공.

## Validation

DeadlineTests 5건 + JobApplicationTests 6건, 총 11건 실패/오류 0. 업무 코드 import는 Java 표준 타입뿐. API·DB 저장·브라우저 검증 미실행.

## Running commands / sessions

없음. Gradle 세션 81633 완료.

## Blockers

로그인 방식·첫 공고 사이트 선택 응답 대기. HTTP·DB 어댑터 미구현.

## Next action

도메인 변경을 작은 단위로 커밋하고 검토 기록·API/데이터 모델의 현재 구현 상태 갱신

## Changes before this checkpoint write

-  M docs/checkpoints/integration.md
- ?? backend/src/main/java/com/applytrack/applications/domain/Deadline.java
- ?? backend/src/main/java/com/applytrack/applications/domain/JobApplication.java
- ?? backend/src/test/java/com/applytrack/applications/domain/DeadlineTests.java
- ?? backend/src/test/java/com/applytrack/applications/domain/JobApplicationTests.java
