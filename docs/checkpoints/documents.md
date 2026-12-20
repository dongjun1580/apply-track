# Checkpoint: documents

- Updated (UTC): 2026-12-20T19:57:28Z
- Work item: F07/F08 확정본 제출 출처 연결 완료
- Branch: feature/letter-confirmation
- Worktree: H:/apply-track
- Existing commit before this checkpoint: de709ef

## Progress

V11에서 submitted_document를 확장해 파일 또는 같은 지원의 확정 COVER_LETTER 참조를 배타 보관한다. 기존 파일 지문/재시도·역할별1개 유지. 확정은 답변/상태 원자 저장, 수정은 고정 입력 새 DRAFT로 복사.

## Validation

최종 통합 backend179/frontend82/build/HTTP101조건 통과, V10→V11 기존 데이터 보존·제약 확인. 실제 브라우저/외부연결은 미검증, 인수인계 참조. 서비스 중단/볼륨 보존.

## Running commands / sessions

None

## Blockers

None

## Next action

후속은 feature/letter-confirmation을 기준으로 진행. AI 추출/생성 또는 독립 지원 관리 기능 계약 정리.

## Changes before this checkpoint write

-  M README.md
-  M docs/api-contract.md
-  M docs/architecture.md
-  M docs/checkpoints/integration.md
-  M docs/data-model.md
-  M docs/development.md
-  M docs/document-contract.md
-  M docs/implementation-map.md
-  M docs/letter-draft-contract.md
-  M docs/project-context.md
