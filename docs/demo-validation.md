# 시연과 검증 범위 (F05)

2026-12-30. 브라우저에서 확인한 사용자 동작과 실제 외부 연결 검증을 구분한다. 아래 스크립트들은 실제 Next.js 화면을 조작하지만 API는 합성 응답으로 가로챈다. 한 계정의 실제 DB를 처음부터 끝까지 사용하는 통합 시연은 아직 완료하지 않았다.

| 사용자 흐름 | 재실행 스크립트 | 최근 결과와 범위 |
|---|---|---|
| 공고 본문 붙여넣기·추출 확인 | `scripts/check-pasted-posting-browser.mjs` | 14조건 PASS. 붙여넣기 우선·선택 주소·합성 자동 조회 실패 뒤 내용 보존. 실제 사람인 조회 검증과 구분 |
| 지원 목록·마감 강조·필터·페이지 | `scripts/check-application-list-browser.mjs` | 20조건 PASS. 실제 계산된 빨강/주황, 한국 시각, URL 복원·오류/재시도 |
| 문항 확인→직접 초안→중간 저장→확정·복사 | `scripts/check-letter-workflow-browser.mjs` | 19조건 PASS. API와 클립보드 모두 합성 구현 |
| 생성 전송문 검토·가림·편집·동의·재요청 | `scripts/check-generation-consent-browser.mjs` | 기존 64조건 PASS. 실제 모델의 응답 품질 검증이 아님 |
| 제출 확인→옛 이력서/확정 자기소개서 연결·열람 | `scripts/check-submission-browser.mjs` | 16조건 PASS. 다운로드는 href만 확인 |
| 개별 전형·전체 결과 기록 | `scripts/check-progress-browser.mjs` | 14조건 PASS. 제출 상태/개별·전체 결과 분리, 실패·재시도, 미저장 입력 보존·제거 취소 |
| 일정·할 일 등록/완료·숨김 | `scripts/check-planning-browser.mjs` | 14조건 PASS. 준비 중 할 일 허용/일정 차단, 한국 시각, 독립 revision·미저장 입력 보존·제거 취소 |

실행은 [개발 환경](development.md)의 기존 컨테이너/Node24/Chrome을 사용한다. 프론트만 시작하려면 `docker compose up -d --no-deps frontend`를 실행하고 홈 화면이 HTTP200이 될 때까지 기다린다. 합성 브라우저 검사에는 백엔드·Google 로그인·외부 API 키가 필요 없다. 백엔드가 꺼져 있으면 `/api/health`가503일 수 있으므로 이 검사 준비 여부는 홈 화면으로 확인한다.

각 스크립트는 `node <스크립트 경로>`로 개별 실행하며 `--help`와 localhost 주소/Chrome 경로 옵션을 제공한다. 전용 브라우저/프로필은 종료 시 정리한다. 완료 후 `docker compose stop frontend`로 중단하고 볼륨은 유지한다. 취소된 조회는 Chrome 취소 이벤트가 입증한 GET/HEAD만 구분하며 저장 요청 오류는 실패로 집계한다.

다음 실제 연결 시연에 남은 항목은 다음과 같다.

- Google 로그인 후 실제 소유자 계정으로 파일 등록·문항·초안·제출 기록의 DB/파일 재조회 연결. 합성 로그인 검증으로 대체하지 않는다.
- 사람인 승인/접근이 준비된 뒤 실제 공고 조회. 현재 붙여넣기/직접 보완 경로와 구분한다.
- 무료 Gemini 프로젝트 확인 뒤 기존 단독 합성1건의 실제 모델 응답 검증. API 단독 검증에는 Google 로그인 값이 필요 없다. 활성화·무료확인 설정은 아직 false다.
- F03/F04 Gmail 수집·감지 검토/사용자 승인 반영은 미완료다. 전형·일정 직접 관리 검증이 메일 연동 완료를 뜻하지 않는다.

복잡한 문서 편집기와 채용 사이트 자동 제출은 [B01/B02](backlog.md)의 후속 범위를 유지한다. 이번 검증은 실제 사이트 제출을 수행하지 않으며, main 병합·배포도 포함하지 않는다.
