# AI 생성 작업·후보 검토 검증 (2026-12-27 최종 확인)

상태: 공급자 중립 내부 흐름의 구현·검증을 완료했다. [초안 PR #21](https://github.com/dongjun1580/apply-track/pull/21), base=`design/ai-letter-generation`. 계약은 [생성 계약](ai-letter-generation-contract.md)을 따른다. 전체 코드 검사와 독립 스키마 검사는12월22일 실행 결과를 확인했고,12월27일 재개 후 실행 HTTP·DB 상태를 확인했다. 실제 AI 호출·품질 검증과 구분한다.

| 검사 | 확인할 결과 | 실행 결과 |
|---|---|---|
| 백엔드 | 입력·소유권·검토 revision·동의·멱등성·미구성503·새 초안 가져오기·작업 상태 회복, 기존 회귀와 bootJar | 전체334건, 실패/오류/스킵0. BUILD SUCCESSFUL 6분23초. 생성 관련26건 포함 |
| 프론트 | 정확한 JSON/출처/문항 검증, 중계 경로·CSRF·크기 한도, 응답 유실 재요청과 오래된 응답 차단, lint/typecheck/build | 전체193건, 실패/취소/스킵0. lint/typecheck/build 통과 |
| 독립 마이그레이션 | V1~V15 합성 기존 데이터에서 V16 적용, 수동·확정본·제출 참조·검토 추출 보존, 정확한 출처 FK·동시 작업 유일·AI 가져오기/파생 계보 | `scripts/check-letter-generation-migration.py` 5개 PASS 그룹. 별도 스키마 트랜잭션 전체 ROLLBACK |
| 실행 HTTP | `scripts/check-letter-generation-http.py`, 기존 경로 회귀 및 health/HTML. 로그인·공급자 호출·업무 쓰기 없음 | 새 경로32+기존10스크립트300=332조건 통과. readiness/health/홈HTML 통과 |

실제 PG/MockMvc 검사에서 후보 성공이 편지를 만들지 않음, 가져오기201/재전송200·현재 입력 변경409·기존 수동본 보존·AI fork 계보·지원 완료 후 읽기/저장 명령 재조회·미전송3회 복구·잘못된 token/세대/만료 lease 결과 게시 차단을 확인했다. 호출 예외/시간 초과는 가짜 포트와 latch로 검사했으며 실제 모델 검증이 아니다.

첫 새 API 검사에서는 가짜 제공자 빈 중복과 CSRF 요청 값을 쿼리로 오인하는 문제가 발견됐다. 별칭 빈을 제거하고 실제 query string만 검사하도록 고친 뒤 전체334건을 통과했다. 프론트 미사용 import·타입 좁히기 오류와 후보 답변 공개 형식도 보완했다. DB는 Flyway1~16 success·업무21테이블0행이며 사용자 데이터를 삭제하지 않았다.

실제 공급자/모델·SDK·외부 전송·비용은 이번 구현에 포함하지 않는다. 실제 Google 로그인·사람인 연결·사용자 브라우저 조작·AI 작성 품질은 별도 검증 대상이다. 기존 초안 덮어쓰기·자동 확정·사이트 제출은 하지 않는다. 파일·개인 문서 내용·자격 증명은 검증 기록이나 저장소에 남기지 않는다.

종료 시 프로젝트 backend/frontend/db 컨테이너를 모두 중단했고 볼륨/worktree를 보존했다. main 병합·배포는 하지 않았다.
