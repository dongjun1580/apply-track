# Checkpoint: openai-budget

- Updated (UTC): 2026-12-27T07:20:00Z
- Work item: F08
- Branch: feature/openai-budget
- Worktree: H:/apply-track-openai-budget
- Existing commit before this checkpoint: 0902ae9

## Progress

OpenAI 연결 계약에 따라 예산/코어 구현을 시작했다. 공통 내부 타입·V17·예산 서비스/JDBC·worker/capability 반영이 범위다. HTTP 어댑터와 화면은 별도 worktree에서 병렬 진행한다. 실제 키/유료 호출은 없다.

## Validation

기존 생성 포트·V16·capability·worker 실패 분기를 확인했다. 새 코드는 아직 미검증이다.

## Running commands / sessions

None

## Blockers

None

## Next action

공통 타입과 V17을 작성하고 예산 저장/정산·worker/capability를 연결한 뒤 단위/PG 검사를 실행한다.

## Changes before this checkpoint write

- ?? docs/checkpoints/openai-budget.md
