# 구현과 검증 대응

갱신: 2026-12-20. 기존 F01~F08은 [서비스 흐름](service-flow.md)의 작업 ID를 유지한다. F00은 기능 개발에 앞선 공통 실행 기반 작업으로 추가했다. 작성한 설계와 실제 구현 완료는 구분한다.

| ID | 완료 조건 | 기준·실제 파일 | 데이터/API·화면 | 검증 결과 | 상태 |
|---|---|---|---|---|---|
| F00 | 컨테이너 빌드·기동, 프론트→백엔드→실제 PostgreSQL 준비 상태, DB 중단 시 실패 표시, 백엔드 테스트·프론트 정적 검사/빌드 | `compose.yaml`, `backend/`, `frontend/`, `scripts/check-foundation.ps1`, [개발 실행](development.md) | 업무 테이블 없음. `/actuator/health/readiness`, `/api/health`, 임시 연결 확인 화면 | Compose 3서비스 healthy, 백엔드 통합 테스트 1건/실패 0·bootJar 성공, lint·typecheck·build 성공, HTTP/화면 확인, DB 중단 시 양쪽 503·복구 후 UP 확인 | 완료 |
| F01 | 준비 중 저장·실제 DB 재조회·목록/상세 표시 | [API 계약 초안](api-contract.md), `applications/domain/JobApplication.java`, `Deadline.java` | 지원 준비·제출 상태와 마감 분류 도메인만 구현. HTTP·DB 저장·스키마 미구현 | 도메인 테스트 11건/실패 0, bootJar 성공. 저장/조회 검증 미실행 | 도메인 일부 구현 |
| F06 | 공고 주소 추출→확인·보완 | [API 계약](api-contract.md), `jobextraction/`, `frontend/src/app/applications/new/` | 직접 공고 주소 검증·공식 HTTP 출력 어댑터·추출 API·후보 편집 화면 구현. 실제 외부 키 연결과 지원 저장은 후속 | 백엔드 전체48건, 프론트6건, lint/typecheck/build, 실제 프록시 HTTP12조건 통과. 실제 사람인·브라우저 조작 미검증 | 키 없이 검증 가능한 범위 구현 |
| F02 | 지원·전형·일정·할 일 수정/삭제와 소유권·충돌 검사 | 같은 기준 문서, `applications/domain/JobApplication.java` | 제출 확인·휴지통/복원 규칙 일부 구현. 실제 인가·수정/삭제 API·DB 및 전형/일정은 미구현 | 위 도메인 테스트로 상태 규칙 확인. API·DB 검증 미실행 | 도메인 일부 구현 |
| F07/F08 | 캡처·파일 재사용/중간 저장·초안 검토, 지원별 실제 제출 서류 보관·재조회 | 같은 기준 문서 | 파일·문항·문서 버전 설계 초안 | 미실행 | 미착수 |
| F03/F04 | Gmail 자동 확인·감지 연결·사용자 승인 반영, 중복/실패 처리 | 같은 기준 문서·[아키텍처](architecture.md) | 메일·감지 설계 초안 | 미실행 | 미착수 |
| F05 | 실제 지원 준비부터 메일 추적까지 전체 흐름 시연 | 같은 기준 문서 | 전체 흐름 | 미실행 | 미착수 |

F00의 DB 준비 상태 확인은 JPA 업무 데이터 저장이나 공고 수집 성공의 증거가 아니다. 실제 업무 테이블·인가·입출력 포트는 해당 기능에서 도입한다. 형식만 맞추기 위한 빈 인터페이스·JPA Entity·사용자 더미 데이터를 먼저 추가하지 않는다.

Google 로그인은 `auth/adapter/web/`에 조건부 OIDC·세션·CSRF 기반을 구현했다. 실제 Google 로그인 및 내부 사용자 UUID의 DB 영속 연결은 아직 검증/구현하지 않았다. 위 전체48건에는 기존 지원 도메인11건, 주소22건, 사람인 매핑/로컬 HTTP9건, 보안3건, Spring/DB/HTTP 통합3건이 포함된다.
