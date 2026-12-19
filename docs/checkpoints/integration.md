# Checkpoint: integration

- Updated (UTC): 2026-12-19T01:10:00Z
- Work item: F06
- Branch: feature/saramin-extraction
- Worktree: H:/apply-track
- Existing commit before this checkpoint: 61760f3

## Progress

사람인 최초 지원 확정, 직접 공고 주소 검증·정규화 구현 및 계약 갱신.

## Validation

컨테이너 단위 테스트 33건(주소 22, 기존 도메인 11) 실패·오류 0, bootJar 성공. 실제 HTTP/DB/브라우저 미검증.

## Running commands / sessions

None

## Blockers

실제 사람인 조회에는 별도 API 키 필요. 공식 API는 상세 업무·자격 요건 본문 미제공.

## Next action

고정 공식 API 출력 어댑터와 응답 매핑·오류 안내·후보 확인 흐름 구현

## Changes before this checkpoint write

-  M docs/api-contract.md
-  M docs/checkpoints/integration.md
-  M docs/implementation-map.md
-  M docs/project-context.md
- ?? backend/src/main/java/com/applytrack/jobextraction/domain/SaraminPostingUrl.java
- ?? backend/src/test/java/com/applytrack/jobextraction/domain/SaraminPostingUrlTests.java
