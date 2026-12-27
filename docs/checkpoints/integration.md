# Checkpoint: integration

- Updated (UTC): 2026-12-27T12:20:13Z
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

없음. 최종 전체 백엔드368개 실패/오류/스킵0, test/bootJar 성공6분16초(bootJar UP-TO-DATE). .local/openai-final-regression.log 및 XML 합계 확인. 업무23테이블0행, backend/frontend/db 중단. Cursor 합성 자료/검증 절차를 검토·통합했고 로컬 DOCX2개 ZIP/XML 본문 일치를 확인했다. 실제 업로드·추출은 미검증이다.

## Blockers and next action

OpenAI 키/활성 플래그와 Google 클라이언트ID/시크릿은 로컬파일·프로세스 환경 모두 미설정이다(boolean만 확인). 사용자 API 키 개념 질문에 서비스용 비밀 인증키와 ChatGPT 별도 과금을 설명했다. 실제 호출 없음. 다음은 실제 연결을 원할 때 로컬 자격 증명 설정 후 docs/openai-live-verification.md 절차에 따른 합성1건 검증이다. 키는 채팅·Cursor·커밋에 전달하지 않는다. 사람인 승인 대기, main 병합·배포 없음.
