# Apply Track

지원한 회사, 채용 마감일, 전형 진행 상황과 합격·불합격 결과를 관리하는 개인용 웹 서비스.

백엔드 취업용 포트폴리오로 약 한 달 동안 개발할 예정이다. 컨테이너 실행 기반, Google 내부 계정 연결, 지원 준비 중 저장·목록·상세, 실제 제출 확인·당시 공고 보존, 기본 서류 파일·불변 버전·지원별 제출본 보관, 문항 캡처 보관·직접 입력/확인, 기본 문서 특정 버전 선택, 직접 작성 초안 중간 저장과 사람인 공고 추출 코드를 구현했다. 실제 Google·사람인 연결은 외부 설정 후 검증한다. [자기소개서 확정·복사·제출본 연결 계약](docs/letter-confirmation-contract.md)과 V11 스키마를 추가했고, 확정·fork·클립보드·확정본 제출 연결의 letters 백엔드와 프론트를 구현·통합했다. 실행 검증 범위는 인수인계를 따른다. 지원 목록의 마감 정렬·필터는 [지원 목록 계약](docs/application-list-contract.md)을 따른다. 백엔드와 프론트를 구현·통합하고 실행 검증했다. 상세 결과는 인수인계를 따른다. 지원 내용 수정·휴지통·복구는 [지원 내용 수정·휴지통·복구 계약](docs/application-management-contract.md)을 따르며, 기존 V1~V11의 `revision`/`trashed_at`을 재사용한다. 백엔드·프론트 구현과 실행 검증을 완료했다. 실제 로그인 브라우저 조작은 미검증이다. 전형 단계·결과 직접 기록은 [전형 단계·결과 직접 기록 계약](docs/application-progress-contract.md)과 V12를 따른다. 제출 상태, 개별 전형 결과 `UNKNOWN`/`PASSED`/`FAILED`, 전체 상태 `IN_PROGRESS`/`FINAL_PASSED`/`FINAL_FAILED`/`WITHDRAWN`은 각각 독립이다. 백엔드·프론트를 구현·통합하고 실행 검증했다. 상세 결과는 인수인계를 따른다. 문항 자동 판독·AI 자기소개서·메일 추적은 후속이다.

- 백엔드: Java · Spring Boot · Spring Data JPA
- DB: PostgreSQL
- 백엔드 아키텍처: 헥사고날(Ports and Adapters)
- 프론트엔드 기본값: Next.js · React · TypeScript
- 개발 실행: Windows에서 Docker Compose 사용
- 개발 버전과 실행·검증 방법: [로컬 컨테이너 개발](docs/development.md)
- 현재 API·물리 스키마: [API 계약](docs/api-contract.md), [데이터 모델의 실제 구현](docs/data-model.md#8-계정지원-등록의-실제-물리-구현-2026-12-20). 선택·초안 테이블은 [데이터 모델 12절](docs/data-model.md#12-기본-문서-선택직접-작성-초안의-실제-물리-구현-f07-2026-12-21), 확정·제출본 출처 확장은 [데이터 모델 13절](docs/data-model.md#13-자기소개서-확정과-제출본-출처의-물리-확장-f07f08-2026-12-21), 수정·휴지통·복구의 기존 컬럼 재사용은 [데이터 모델 14절](docs/data-model.md#14-지원-내용-수정휴지통복구의-물리-재사용-f02-2026-12-21), 전형·전체 결과의 V12 확장은 [데이터 모델 15절](docs/data-model.md#15-전형-단계와-전체-결과의-물리-구현-f02-2026-12-21)에 구분했다. 실제 배포 환경은 미정이다.
- 파일 보관: `/documents`에서 PDF·DOCX 최대10MiB를 기본 서류로 등록한다. 지원 완료 후 상세에서 특정 파일 버전, 실제 최종 파일, 또는 같은 지원의 확정 자기소개서 중 하나를 보관한다. 기본 서류를 교체/목록 제거해도 기존 제출본을 유지한다. 확정본 연결 화면을 구현했다. 실제 로그인 브라우저 검증은 미실행이다. [파일·문서 계약](docs/document-contract.md), [확정·복사·제출본 연결 계약](docs/letter-confirmation-contract.md)을 참고한다.
- 지원 준비: 지원 상세의 준비 화면에서 PNG/JPG 캡처를 보관하고 문항·제한·확인 상태를 직접 저장한다. 이미지 자동 판독은 아직 연결하지 않았다. [문항 준비 계약](docs/preparation-contract.md)을 참고한다.
- 기본 문서 선택: `/applications/{id}/preparation/sources`에서 이력서·자기소개서의 특정 버전을 고른다. 문서를 숨겨도 기존 선택은 유지한다. [문서 선택·초안 계약](docs/letter-draft-contract.md)을 참고한다.
- 직접 작성 초안: `/applications/{id}/letters`에서 확인한 문항과 선택한 버전을 고정한 빈 답변 DRAFT를 만들고, 상세에서 답변을 중간 저장한다. 확정은 답변 저장과 CONFIRMED 고정을 한 번에 처리하고, 확정본은 수정하지 않는다. 수정이 필요하면 고정 입력을 복사한 새 DRAFT를 만든다. 복사는 확정되어 저장된 답변만 브라우저 클립보드에 쓴다. 글자 수 제한이 알려진 문항은 앱 기준으로 검사하고, 바이트·미확인 제한은 UTF-8 참고 값만 보여 주며 사용자가 실제 사이트 기준을 확인해야 한다. 확정·복사는 지원 상태를 유지하며, 채용 사이트 제출은 사용자가 직접 수행한다. letters 백엔드와 화면을 연결했다. 실제 브라우저 클립보드 검증은 미실행이다. [확정·복사·제출본 연결 계약](docs/letter-confirmation-contract.md)을 참고한다.
- 지원 목록: `/applications` 기본 화면은 준비 중·마감 가까운 순·마감 전체다. `GET /api/applications`의 생략 기본값은 기존 호환을 위해 전체·최신순·마감 전체다. 마감 판정과 필터는 한국 시간 기준이며, 날짜/시각이 지난 건·상시 채용·마감일 미확인을 구분한다. 상세는 [지원 목록 계약](docs/application-list-contract.md)을 따른다. 백엔드·프론트 통합과 실행 검증을 완료했다. 실제 로그인 브라우저 조작은 미검증이다.
- 지원 내용 수정·휴지통·복구: 활성 상세에서 현재 공고·메모를 수정하고, 확인 후 휴지통으로 옮기며 `/applications/trash`에서 복구한다. 준비 중·지원 완료 모두 현재 정보만 바꾸고, 제출 당시 공고·초안/확정본 입력·제출 파일은 유지한다. 영구 삭제·자동 비우기·제출일 정정은 이번 범위 밖이다. 상세는 [지원 내용 수정·휴지통·복구 계약](docs/application-management-contract.md)을 따른다. 백엔드·프론트를 구현·통합하고 실행 검증했다. 실제 로그인 브라우저 조작은 미검증이다.
- 전형·결과 직접 기록: 활성 지원 상세의 ‘전형·결과 관리’에서 `/applications/{id}/progress`로 이동한다. 개별 전형 결과는 `UNKNOWN`/`PASSED`/`FAILED`, 전체 상태는 `IN_PROGRESS`/`FINAL_PASSED`/`FINAL_FAILED`/`WITHDRAWN`이며 서류 합격이 최종 합격을 뜻하지 않는다. 실제 새 기록은 지원 완료 후에만 허용하고, 준비 중은 조회와 지원 완료 안내만 한다. 같은 면접 단계도 별도 ID로 반복 등록할 수 있다. 제거는 숨김이며 같은 등록 키 재시도로 다시 살리지 않는다. 전형 revision과 전체 상태 revision은 각각 검사하고, 지원 제출 revision은 유지한다. 상세는 [전형 단계·결과 직접 기록 계약](docs/application-progress-contract.md)을 따른다. 백엔드·프론트를 구현·통합하고 실행 검증했다. 실제 로그인 브라우저 조작은 미검증이다.

개인 에이전트 키트와 HTML 학습 자료는 `H:/study-agent-kit`에 분리해 보관한다. 개발 지침은 [AGENTS.md](AGENTS.md)를 따른다.

다음 작업을 이어갈 때는 [프로젝트 기준과 인수인계](docs/project-context.md)를 먼저 확인한다. 목표, 현재 상태, 미정 사항과 다음 작업 순서를 기록한다.

전체 목표와 후속 설계는 [서비스 흐름과 MVP 설계 초안](docs/service-flow.md)에 정리한다. 실제 구현·검증 상태는 [구현 대응표](docs/implementation-map.md)에서 구분한다.

전체 데이터 관계와 제약 후보는 [데이터 관계 설계 초안](docs/data-model.md)에서 검토한다. 계정·지원·파일·문항·선택·초안·확정 확장에 적용한 Flyway 마이그레이션과 나머지 목표 설계를 구분한다. 수정·휴지통·복구는 기존 `revision`/`trashed_at`을 재사용하며 새 마이그레이션은 없다. 전형·전체 결과는 V12로 `job_application`을 확장하고 `application_stage`를 추가하며, 독립 스키마에서 기존 V11 데이터 보존과 제약 검증을 통과했다.

포트·어댑터 책임과 외부 호출·자동 수집·트랜잭션 경계는 [아키텍처 검토 초안](docs/architecture.md)에 정리한다. 업무 경계는 검토안이며 공통 실행 기반의 실제 검증 결과는 [구현 대응표](docs/implementation-map.md)에 기록한다.

GitHub 운영과 기능별 브랜치·작업 폴더 분리는 [개발 협업 방식](docs/development-workflow.md)을 따른다.
