# Checkpoint: integration

- Updated (UTC): 2026-12-27T07:35:07Z
- Work item: F08
- Branch: feature/openai-letter-generation
- Worktree: H:/apply-track
- Reviewed implementation commit: cdaa93a
- Draft PR: https://github.com/dongjun1580/apply-track/pull/24

## Progress

OpenAI GPT-5.4 mini·앱 월$5 제안 승인 후 예산/core·HTTP·화면의 Cursor 초안을 통합했다. 기본 비활성, 실제키 미설정, 새 SDK 없음. V17 공유 UTC 예산 예약/보류/정산과 비용/보관 동의를 구현했다. 최초 중복 초안의 중복 catch/validator·누락 import·테스트 기대코드 오류를 수정했다.

## Validation

프론트223개/lint/typecheck/build PASS. 최초 백엔드 전체361개 중360개 PASS/1개 기대코드 오류 수정 후 최종 관련30개(HTTP20·PG7·정책3)와 bootJar PASS. 전체368개 최종 재실행은 아님. 독립 V16→V17 기존 모든 행 보존·제약 probe PASS/ROLLBACK. Chrome 합성 API43조건·붙여넣기11조건 PASS. 서버 HTTP78조건/readiness UP/health200/홈HTML200 PASS. V17 success·업무23테이블0행. 실제키/유료 모델 호출/실제품질은 미검증.

## Running commands / sessions

없음. backend/frontend/db 중단, docker compose ps 활성 컨테이너 없음. 전용 Chrome 프로세스·프로필 없음. 볼륨/worktree 보존. main 병합·배포 없음.

## Blockers and next action

실제키는 로컬 비공개 .env에서만 설정한다. 개발 문서에 따라 명시적으로 활성화한 뒤 비민감 합성1건의 실제 접근·품질·요금 확인이 다음이다. Google/사람인 실제 연결은 별도이며 사람인 승인 대기다. 인수인계/검증 기록 갱신분을 검토 후 commit/push하고 PR 본문을 최종 결과로 갱신한다.
