# Checkpoint: integration

- Updated (UTC): 2026-12-27T07:14:11Z
- Work item: F08
- Branch: feature/openai-letter-generation
- Worktree: H:/apply-track
- Existing commit before this checkpoint: 0902ae9

## Progress

OpenAI GPT-5.4 mini·앱월5달러 제안에 진행 요청받아 구현착수. 키설정없음(boolean만확인). 새SDK없이기존HTTP/Jackson·V17지속예산·요금/보관표시 계약 고정.

## Validation

예산/core·HTTP·화면 커밋 통합. 기본 어댑터/예산 DI 연결. 컴파일 누락 import 수정. 프론트 223개 테스트와 lint/typecheck/build 통과(exit0). 독립 V16→V17 probe에서 모든 기존 행 보존·월/상태/불변 스냅샷/FK/중복예약 제약 PASS 후 ROLLBACK. 백엔드 test/bootJar 실행 중이며 결과 미확정. 유료/외부 호출 없음.

## Running commands / sessions

최초 전체 백엔드361개 중1실패(호출당 LimitExceeded의 테스트 기대코드 오류), 나머지360개 통과. 테스트 기대값을 LIMIT_EXCEEDED로 수정했다. 후속 HTTP 스키마/한국어 지시와 PG7개 테스트 통합. 관련 테스트/bootJar session67178(.local/openai-focused.log) 실행 중. 브라우저 동의/비용/차단43조건 PASS0FAIL. 최초 프론트 시작 전 접속실패 후, 준비된 dev 서버에서 재실행해 통과. backend 미실행 때문에 frontend 종합 health는503였으며 런타임 통합 검증은 남아 있다. 초안 PR24 생성·push 완료.

## Blockers

None

## Next action

백엔드 결과 확인·후속 PG/HTTP 테스트 통합·런타임/브라우저 검증·인수인계 갱신. 실제키 미설정으로 유료 실호출 검증은 보류.

## Changes before this checkpoint write

- No uncommitted changes at the time of capture.
