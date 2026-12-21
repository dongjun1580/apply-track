통합 검증 갱신 (2026-12-21): 담당 CLI는 종료됐고 최종 구현은 feature/capture-ocr 및 PR #18을 따른다. 통합 백엔드306건/bootJar·프론트179건/lint/typecheck/build·HTTP277조건과 health/HTML을 통과했다. 실제 native3건과 가짜 CLI13건을 구분하며 최종 결과는 ../capture-ocr-validation.md에 기록했다. 모든 프로젝트 컨테이너는 중단했고 볼륨/worktree를 보존했다. 아래 담당 초안 당시 미검증/다음 단계 기록보다 이 통합 결과를 우선한다.

# Checkpoint: capture-ui

- Updated (UTC): 2026-12-21T08:20:00Z
- Work item: F07 캡처 OCR 준비 화면·BFF
- Branch: feature/capture-ui
- Worktree: H:/apply-track-capture-ui
- Existing commit before this checkpoint: unknown (git 조회 금지)

## Progress

캡처 OCR 준비 화면과 BFF를 프론트에만 구현했다. 문서 추출 응답·경로는 그대로 두었다. `automaticExtractionAvailable`는 true/false를 받는다. 준비 중이고 읽기가 가능할 때만 캡처별 읽기 요청을 보여 주고, 불가하면 직접 입력을 안내한다. 지원 완료·숨김 출처는 기록 조회로 이전 결과를 본다. 원문은 준비 화면의 별도 패널에서 작업 목록·상태·실패·재시도·미리보기 페이지로 확인한다. 문항 후보를 추정하지 않고, 사용자가 고르거나 고친 글만 로컬 문항 초안에 넣는다. 5000자 초과는 자르거나 나누지 않는다. 추가는 새 UUID, confirmed=false, 제한/공백 UNKNOWN이다. 자동 PUT/저장/확인은 없다. 늦은 폴링은 문항 초안을 바꾸지 않는다. 생성/재시도 requestId는 불명 실패 뒤에도 유지한다.

목록에서 숨긴 캡처는 준비 GET에 없으므로, 숨긴 캡처의 기록은 현재 보이는 캡처 목록으로는 다시 열 수 없다. 보이는 캡처의 `sourceHidden` 기록과 지원 완료 기록은 목록 조회로 본다.

## Validation

사용자 지시로 테스트·lint·typecheck·build·Docker·네트워크는 실행하지 않았다. 미검증 상태를 완료로 쓰지 않는다.

## Running commands / sessions

None

## Blockers

None

## Next action

루트가 프론트 테스트·lint·typecheck와 백엔드 캡처 OCR API 결합, BFF HTTP, 준비 화면 브라우저 흐름을 검증한다.

## Changed files

- frontend/src/lib/preparation-response.ts
- frontend/src/lib/backend-proxy.ts
- frontend/src/lib/capture-extraction-response.ts
- frontend/src/lib/capture-extraction-request.ts
- frontend/src/lib/capture-extraction-query.ts
- frontend/src/lib/capture-extraction-draft.ts
- frontend/src/app/api/applications/[id]/preparation/captures/[captureId]/extractions/route.ts
- frontend/src/app/api/applications/[id]/preparation/extractions/route.ts
- frontend/src/app/api/applications/[id]/preparation/extractions/[extractionId]/route.ts
- frontend/src/app/api/applications/[id]/preparation/extractions/[extractionId]/preview/route.ts
- frontend/src/app/applications/[id]/preparation/capture-ocr-panel.tsx
- frontend/src/app/applications/[id]/preparation/preparation-screen.tsx
- frontend/src/app/applications/[id]/preparation/page.tsx
- frontend/tests/preparation-response.test.mjs
- frontend/tests/capture-extraction-response.test.mjs
- frontend/tests/capture-extraction-query.test.mjs
- frontend/tests/capture-extraction-draft.test.mjs
- frontend/tests/capture-extraction-proxy.test.mjs
- docs/checkpoints/capture-ui.md

## Root checks needed

- 프론트 node 테스트: 기존 preparation-response true/false, 새 capture-extraction response/query/draft/proxy, 기존 document-extraction 회귀
- lint / typecheck
- 백엔드 캡처 OCR API와 BFF 경로·쿼리·CSRF·1MiB 한도 결합
- 준비 화면: 가용/불가, 요청·폴링 종료, 실패 재시도, 미리보기, 초안 추가 후 수동 저장, 지원 완료 읽기 전용, dirty 초안 유지
- 문서 추출 화면·응답이 그대로인지 확인

## Changes before this checkpoint write

- 위 Changed files와 동일. 커밋하지 않음.
