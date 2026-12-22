# 캡처 판독 이력 검증 기록

2026-12-22. [구현 계약](capture-history-contract.md), [초안 PR #19](https://github.com/dongjun1580/apply-track/pull/19).

| 검사 | 실제 결과 |
|---|---|
| 백엔드 전체 | 308건, 실패/오류/스킵0, bootJar 성공. 기존 실제 native OCR3건과 가짜CLI13건 포함 |
| 실제 PG/인증 MockMvc | 작업 있는 캡처만 중복 없이 조회, 생성 시각/UUID 정렬과 페이지, 숨김 순번25·지원 완료·엔진 비활성 조회, 타인/휴지통404, query400, private/no-store, 원문/작업 파일명 미노출, 지원/준비 revision·문항/작업 수 불변 |
| 프론트 | 182건, 실패/취소/스킵0, lint/typecheck/최종build 성공. 새 query/메타데이터/프록시 가드·빈 이후 페이지·정확 UUID와 기존 흐름 회귀 |
| 실제 HTTP | 새 이력23 + 기존OCR22 + 기존회귀255 = 300조건. 페이지/준비 화면의 이력 링크·인증401·잘못된 경로/메서드/쿼리·기존CSRF/Origin/본문상한 포함. 업무 데이터 쓰기 없음 |
| 실행/종료 | backend readiness·frontend health UP와 홈HTML, 실제 Docker init PID1, Flyway1~15 성공, 업무17테이블0행 확인. 모든 프로젝트 컨테이너 중단, 볼륨/worktree 보존 |

서비스의 기존 worker와 테스트 worker가 같은 큐를 claim하지 않게 검사 중 backend 서비스를 중단하고 일회성 컨테이너를 사용했다. 첫 전체 실행의 기존 OCR 종료 테스트2건 실패 후, 반복 갱신 PID 파일/동적 손자 하네스를 단일 손자와 원자 기록으로 수정했다. 시작 지연을 감안한3초 timeout에서도 TIMEOUT·모든 기록 PID 사멸·정리·후속 실행과8초 시간 단언을 유지했다. Docker 내장 init을 적용하고 최종 전체를 다시 통과했다. 어댑터의 미정리 시 불가 처리·종료 단언은 제거하지 않았다.

화면의 한국어 문자열과 다운로드 경로를 루트에서 보완했다. 원문은 기존 패널의 React 텍스트 표시를 재사용하고, historyOnly 모드는 POST/재시도/문항 추가 handler와 화면을 모두 막는다. API 목록은 파일 메타데이터만 투영한다. 새 테이블/마이그레이션·런타임 패키지 설치는 없다.

실제 Google 로그인 브라우저 조작·화면 선택/다운로드 클릭을 직접 실행한 검증은 미수행이다. 합성 DB/MockMvc/HTTP·node 검사와 구별한다. AI 실제 생성·Gmail·배포·main 병합은 이번 구현에 포함하지 않는다.
