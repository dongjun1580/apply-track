# Checkpoint: integration

- Updated (UTC): 2026-12-27T12:14:00Z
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

후속 전체 백엔드 test/bootJar 실행 중: session74221, .local/openai-final-regression.log. DB만 기동했다. 최종368개 결과는 아직 미확정이다. Cursor 담당은 별도 worktree에서 비민감 실제 검증 자료/절차 문서 초안을 작성 중이다.

## Blockers and next action

후속 진행 요청 후 확인한 OpenAI 키/활성 플래그와 Google 클라이언트ID/시크릿은 미설정이다(설정 여부 boolean만 확인). 실제 호출은 불가하며 사용자에게 로컬 설정 완료 여부를 요청했다. 키는 채팅·Cursor·커밋에 전달하지 않는다. 키 없이 가능한 전체 회귀와 합성 자료/실제 검증 절차를 마무리한 뒤 결과를 갱신하고 컨테이너를 중단한다. 사람인 승인 대기, main 병합·배포 없음.
