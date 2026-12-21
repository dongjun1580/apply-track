# Checkpoint: integration

- Updated (UTC): 2026-12-21T07:27:59Z
- Work item: F07/F08 추출 런타임 검증 보완
- Branch: feature/local-document-extraction
- Worktree: H:/apply-track
- Existing commit before this checkpoint: fb3e9b1

## Progress

중단 후 Docker엔진 재기동·3서비스 healthy. 기존HTTP249조건과health/HTML통과. 새추출검사에서 빈본문이 BFF형식검사400을 먼저 받아 정상payload로 CSRF검사하도록수정. 새개별GET/POST의불필요쿼리400을계약에맞춤.

## Validation

backend279건/bootJar 및이전frontend168건/lint/type/build통과. 기존HTTP249통과. 변경된새BFF3경로와HTTP33은재검사대기.

## Running commands / sessions

None

## Blockers

None

## Next action

frontend checks·새추출HTTP33재검사, 최종문서/PR

## Changes before this checkpoint write

-  M frontend/src/app/api/document-versions/[versionId]/extractions/route.ts
-  M frontend/src/app/api/extractions/[id]/review/route.ts
-  M frontend/src/app/api/extractions/[id]/route.ts
-  M scripts/check-extraction-http.py
