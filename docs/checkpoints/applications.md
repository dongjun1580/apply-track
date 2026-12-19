# Checkpoint: applications

- Updated (UTC): 2026-12-19T20:41:05Z
- Work item: F06
- Branch: feature/saramin-client
- Worktree: H:/apply-track-saramin
- Existing commit before this checkpoint: 02fd579

## Progress

사람인 조회·응답 후보·포트/컨트롤러 구현. 키 없는 동작·로컬 HTTP 검증 완료.

## Validation

주소22 + 클라이언트6 + 로컬HTTP3 =31건 실패0 및 bootJar 성공. 이후 종료 수명 bean 개선은 통합 재검증 필요. 실제 사람인 호출 안함.

## Running commands / sessions

None

## Blockers

None

## Next action

통합 담당이 코드 검토 후 합치고 보안·화면 통합 검증

## Changes before this checkpoint write

- ?? backend/src/main/java/com/applytrack/jobextraction/adapter/ExtractionConfiguration.java
- ?? backend/src/main/java/com/applytrack/jobextraction/adapter/ExtractionController.java
- ?? backend/src/main/java/com/applytrack/jobextraction/adapter/SaraminClient.java
- ?? backend/src/main/java/com/applytrack/jobextraction/application/ExtractPosting.java
- ?? backend/src/main/java/com/applytrack/jobextraction/application/ExtractionCandidate.java
- ?? backend/src/main/java/com/applytrack/jobextraction/application/ExtractionFailure.java
- ?? backend/src/main/java/com/applytrack/jobextraction/application/ExtractionService.java
- ?? backend/src/main/java/com/applytrack/jobextraction/application/PostingLookup.java
- ?? backend/src/test/java/com/applytrack/jobextraction/adapter/SaraminClientTests.java
- ?? backend/src/test/java/com/applytrack/jobextraction/adapter/SaraminTransportTests.java
- ?? docs/checkpoints/applications.md
