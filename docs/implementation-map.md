# 구현과 검증 대응

갱신: 2026-12-21. 기존 F01~F08은 [서비스 흐름](service-flow.md)의 작업 ID를 유지한다. F00은 기능 개발에 앞선 공통 실행 기반 작업으로 추가했다. 작성한 설계와 실제 구현 완료는 구분한다.

| ID | 완료 조건 | 기준·실제 파일 | 데이터/API·화면 | 검증 결과 | 상태 |
|---|---|---|---|---|---|
| F00 | 컨테이너 빌드·기동, 프론트→백엔드→실제 PostgreSQL 준비 상태, DB 중단 시 실패 표시, 백엔드 테스트·프론트 정적 검사/빌드 | `compose.yaml`, `backend/`, `frontend/`, `scripts/check-foundation.ps1`, [개발 실행](development.md) | `/actuator/health/readiness`, `/api/health` 실행 기반. 현재 업무 스키마는 F01/F02에 구분 | Compose 3서비스 healthy, 기반 통합 검사·빌드, DB 중단503·복구UP 확인. 최신 전체 검사 결과는 인수인계 참조 | 완료 |
| F01 | 준비 중 저장·실제 DB 재조회·목록/상세 표시 | [API 계약](api-contract.md), `applications/`, 계정 포트, V1~V3, `/applications` 화면 | 내부 UUID 연결·지원 등록/재시도·소유자별 목록 요약/상세와 화면 구현 | 실제 DB/보안 필터를 통과한 저장·재조회·타인404·동시 요청 검증. 큰 본문20건 목록/상세 회귀 검사 포함. 최신 결과는 인수인계 참조 | 구현 / 실제 Google·브라우저 검증 대기 |
| F06 | 공고 주소 추출→확인·보완 | [API 계약](api-contract.md), `jobextraction/`, `/applications/new/` | 주소 검증·고정 공식 HTTP 어댑터·후보 편집·준비 중 저장 연결 구현 | 합성/로컬 HTTP와 키 미설정 안내 검증. 실제 사람인·Google·브라우저 조작 미검증 | 키 없이 검증 가능한 범위 구현 |
| F02 | 지원·전형·일정·할 일 수정/삭제와 소유권·충돌 검사 | `applications/`, V4, 상세 제출 확인 폼, [API 계약](api-contract.md) | 실제 제출 확인 API·날짜/체크 UI·revision 경합·제출 당시 공고 보존 구현. 일반 수정/휴지통/정정·전형/일정은 후속 | PG 제출 확인10건(동시성 포함), 웹 소유권/CSRF/중복/충돌·본문 응답 검증. 전체 백엔드72건·프론트18건·런타임27조건 통과 | 제출 확인 구현 / 나머지 후속 |
| F07/F08 | 캡처·파일 재사용/중간 저장·초안 검토, 지원별 실제 제출 서류 보관·재조회 | [파일·문서 계약](document-contract.md), [문항 준비 계약](preparation-contract.md), [문서 선택·초안 계약](letter-draft-contract.md), [확정·복사·제출본 연결 계약](letter-confirmation-contract.md), `files/`·`documents/`·`preparation/`·`preparationsources/`·`letters/`, V5~V11, `/documents`, 지원 상세/준비/선택/초안 화면 | PDF/DOCX 불변 문서·제출본 보관, PNG/JPEG 캡처, 문항 직접 입력/확인, 특정 문서 버전 선택, 빈 답변 직접 작성 DRAFT 중간 저장. 확정은 답변과 CONFIRMED를 원자 고정하고, fork는 고정 입력을 새 DRAFT로 복사한다. 복사는 확정 저장 답변만 브라우저 클립보드에 쓴다. 제출본은 파일 버전 또는 확정 자기소개서 중 하나다. 확정·복사는 지원 상태를 유지하며 채용 사이트 제출은 사용자가 직접 수행한다. 자동 판독·AI 생성은 후속 | 이전 선택·초안 확장: 백엔드160건/bootJar, 프론트75건/lint/typecheck/build 통과. 실제 PG/비공개 파일 결합 검증·V8→V10 보존·HTTP90조건/health 통과. 확정 확장: 백엔드179건/bootJar, 프론트82건/lint/typecheck/build, HTTP101조건/health 통과. V10→V11 보존/제약 검증 통과. 브라우저 조작·클립보드는 미검증. 실제 Google·브라우저 미검증. 상세는 인수인계 참조 | 파일·문항·선택·직접 작성 초안 구현 / 확정·복사·확정본 제출 연결 구현 / 자동 판독·AI 후속 |
| F03/F04 | Gmail 자동 확인·감지 연결·사용자 승인 반영, 중복/실패 처리 | 같은 기준 문서·[아키텍처](architecture.md) | 메일·감지 설계 초안 | 미실행 | 미착수 |
| F05 | 실제 지원 준비부터 메일 추적까지 전체 흐름 시연 | 같은 기준 문서 | 전체 흐름 | 미실행 | 미착수 |

F00의 DB 준비 상태 확인은 JPA 업무 데이터 저장이나 공고 수집 성공의 증거가 아니다. 실제 업무 테이블·인가·입출력 포트는 해당 기능에서 도입한다. 형식만 맞추기 위한 빈 인터페이스·JPA Entity·사용자 더미 데이터를 먼저 추가하지 않는다.

Google 로그인은 `auth/`에 조건부 OIDC·세션·CSRF와 내부 UUID 영속 연결을 구현했다. 실제 PostgreSQL에서 동시 최초 로그인과 등록 재전송을 검증했다. 실제 Google 로그인·브라우저 조작·운영 배포는 여전히 별도 검증 대상이다. 목록 DB 쿼리 projection 최적화, 마감 정렬/필터, 일반 수정/휴지통 API는 후속이다.
