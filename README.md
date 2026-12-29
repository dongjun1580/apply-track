# Apply Track

지원한 회사, 채용 마감일, 전형 진행 상황과 합격·불합격 결과를 관리하는 개인용 웹 서비스.

현재 화면별 브라우저 검사 결과와 실제 연결 시연에 남은 항목은 [시연 검증 범위](docs/demo-validation.md)에 정리한다. 합성 API 검사와 실제 Google·DB·외부 제공자 연결을 구분하며, 전체 MVP 완료를 의미하지 않는다.

생성 전송 대상은 화면에서 확인한 제공자·모델과 서버 예약을 비교하고, 달라지면 새 작업 없이 재동의를 요구한다. [동의 계약](docs/generation-consent-binding-contract.md)을 따르며 검토 전송문과 무료 Gemini 연결은 [구현 계약](docs/gemini-reviewed-transmission-contract.md)까지 구현했다. 무료 프로젝트 확인 대기로 실제 생성 호출은 아직 검증하지 않았다.

공고 등록은 본문 붙여넣기→후보 확인·선택 반영/직접 보완→로그인 후 준비 중 저장을 기본으로 한다. 주소는 참고용 선택 입력이고 사람인 자동 가져오기는 접힌 선택 기능이므로 API 승인에 의존하지 않고 작성할 수 있다. 명확한 라벨만 로컬 규칙으로 분리하며 전체 본문은 상세 업무 후보에 보존한다. 미리보기에는 외부 API/AI를 쓰지 않는다. [붙여넣기 계약](docs/pasted-posting-contract.md)과 [검증 결과](docs/pasted-posting-validation.md)를 참고한다.

백엔드 취업용 포트폴리오로 약 한 달 동안 개발하는 프로젝트다. 지원 등록·마감일·휴지통/복구·실제 제출 확인, 문서의 불변 버전/제출본 보관, 문항 준비와 자기소개서 직접 작성·중간 저장·확정·복사, 전형 결과·일정·할 일 관리를 구현했다.

PDF/DOCX 내용을 로컬에서 추출하고, PNG/JPEG 문항 캡처는 Tesseract 한국어·영어 OCR로 읽는다. 읽은 글은 사용자가 수정해 미확인 문항 초안에 넣고 직접 저장·확인한다. 목록에서 제거한 캡처의 원본과 판독 결과도 지원별 이력 화면에서 다시 확인할 수 있다. [문서 추출 계약](docs/local-document-extraction-contract.md)과 [캡처 OCR 계약](docs/capture-ocr-contract.md), [판독 이력 계약](docs/capture-history-contract.md)을 따른다.

Google 로그인과 사람인 공고 추출 코드는 있으며 실제 외부 연결·로그인 브라우저 검증은 남아 있다. AI 자기소개서의 작업 큐·후보 검토·새 AI 초안 가져오기는 [구현 계약](docs/ai-letter-generation-contract.md)과 [검증 상태](docs/ai-letter-generation-validation.md)를 따른다. 실제 공급자는 미연결이므로 새 생성은503으로 거절한다. Gmail 자동 추적은 미구현이다. 복잡한 문서 편집기와 채용 사이트 자동 제출은 [후속 목록](docs/backlog.md)에 유지한다. 전체 MVP 완료 상태가 아니다.

최신 구현·검증·다음 작업은 [인수인계](docs/project-context.md)를 기준으로 확인한다.

- 백엔드: Java · Spring Boot · Spring Data JPA
- DB: PostgreSQL
- 백엔드 아키텍처: 헥사고날(Ports and Adapters)
- 프론트엔드 기본값: Next.js · React · TypeScript
- 개발 실행: Windows에서 Docker Compose 사용
- 개발 버전과 실행·검증 방법: [로컬 컨테이너 개발](docs/development.md)
- 현재 API·물리 스키마: [API 계약](docs/api-contract.md), [데이터 모델의 실제 구현](docs/data-model.md#8-계정지원-등록의-실제-물리-구현-2026-12-20). 선택·초안 테이블은 [데이터 모델 12절](docs/data-model.md#12-기본-문서-선택직접-작성-초안의-실제-물리-구현-f07-2026-12-21), 확정·제출본 출처 확장은 [데이터 모델 13절](docs/data-model.md#13-자기소개서-확정과-제출본-출처의-물리-확장-f07f08-2026-12-21), 수정·휴지통·복구의 기존 컬럼 재사용은 [데이터 모델 14절](docs/data-model.md#14-지원-내용-수정휴지통복구의-물리-재사용-f02-2026-12-21), 전형·전체 결과의 V12 확장은 [데이터 모델 15절](docs/data-model.md#15-전형-단계와-전체-결과의-물리-구현-f02-2026-12-21), 일정·할 일의 V13 테이블은 [데이터 모델 16절](docs/data-model.md#16-일정과-확인할-일의-물리-구현-f02-2026-12-21), 로컬 문서 추출의 V14 `content_extraction`은 [데이터 모델 17절](docs/data-model.md#17-로컬-문서-텍스트-추출의-물리-구현-f07f08-2026-12-21)에 구분했다. 실제 배포 환경은 미정이다.
- 파일 보관: `/documents`에서 PDF·DOCX 최대10MiB를 기본 서류로 등록한다. 지원 완료 후 상세에서 특정 파일 버전, 실제 최종 파일, 또는 같은 지원의 확정 자기소개서 중 하나를 보관한다. 기본 서류를 교체/목록 제거해도 기존 제출본을 유지한다. 확정본 연결 화면을 구현했다. 실제 로그인 브라우저 검증은 미실행이다. [파일·문서 계약](docs/document-contract.md), [확정·복사·제출본 연결 계약](docs/letter-confirmation-contract.md)을 참고한다.
- 문서 내용 추출: 소유한 정확한 PDF/DOCX 문서 버전에서 로컬로 텍스트를 읽고, 작업 상태·미리보기·사용자 검토를 둔다. 성공해도 완전성은 `UNVERIFIED`이며 경고는 항상 남는다. 검토 완료가 AI 입력 준비나 문항 반영을 뜻하지 않는다. 보호·스캔·손상 문서는 가짜 전체 성공으로 두지 않는다. 추출은 부모 문서·초안/확정본·원본 파일을 바꾸지 않는다. 캡처 OCR은 별도 판독 흐름으로 연결했다. 실제 AI 공급자·Gmail은 미연결이며, 준비 화면의 `automaticExtractionAvailable`는 `false`다. 상세는 [로컬 문서 추출 구현 계약](docs/local-document-extraction-contract.md)을 따르며, 설계 배경은 [통합 설계](docs/content-extraction-plan.md)에 둔다. 계약상 화면은 `/document-versions/{versionId}/extractions`와 `/extractions/{id}`이며, 화면·BFF 통합과 실행 검증을 완료했다.
- 지원 준비: 지원 상세의 준비 화면에서 PNG/JPG 캡처를 보관하고 문항·제한·확인 상태를 직접 저장한다. 이미지 판독과 판독 이력을 연결했고, 사용자가 수정한 글을 미확인 문항으로 가져와 저장·확인한다. [문항 준비 계약](docs/preparation-contract.md)을 참고한다.
- 기본 문서 선택: `/applications/{id}/preparation/sources`에서 이력서·자기소개서의 특정 버전을 고른다. 문서를 숨겨도 기존 선택은 유지한다. [문서 선택·초안 계약](docs/letter-draft-contract.md)을 참고한다.
- 직접 작성 초안: `/applications/{id}/letters`에서 확인한 문항과 선택한 버전을 고정한 빈 답변 DRAFT를 만들고, 상세에서 답변을 중간 저장한다. 확정은 답변 저장과 CONFIRMED 고정을 한 번에 처리하고, 확정본은 수정하지 않는다. 수정이 필요하면 고정 입력을 복사한 새 DRAFT를 만든다. 복사는 확정되어 저장된 답변만 브라우저 클립보드에 쓴다. 글자 수 제한이 알려진 문항은 앱 기준으로 검사하고, 바이트·미확인 제한은 UTF-8 참고 값만 보여 주며 사용자가 실제 사이트 기준을 확인해야 한다. 확정·복사는 지원 상태를 유지하며, 채용 사이트 제출은 사용자가 직접 수행한다. letters 백엔드와 화면을 연결했다. 실제 브라우저 클립보드 검증은 미실행이다. [확정·복사·제출본 연결 계약](docs/letter-confirmation-contract.md)을 참고한다.
- 지원 목록: `/applications` 기본 화면은 준비 중·마감 가까운 순·마감 전체다. `GET /api/applications`의 생략 기본값은 기존 호환을 위해 전체·최신순·마감 전체다. 마감 판정과 필터는 한국 시간 기준이며, 날짜/시각이 지난 건·상시 채용·마감일 미확인을 구분한다. 상세는 [지원 목록 계약](docs/application-list-contract.md)을 따른다. 백엔드·프론트 통합과 실행 검증을 완료했다. 실제 로그인 브라우저 조작은 미검증이다.
- 지원 내용 수정·휴지통·복구: 활성 상세에서 현재 공고·메모를 수정하고, 확인 후 휴지통으로 옮기며 `/applications/trash`에서 복구한다. 준비 중·지원 완료 모두 현재 정보만 바꾸고, 제출 당시 공고·초안/확정본 입력·제출 파일은 유지한다. 영구 삭제·자동 비우기·제출일 정정은 이번 범위 밖이다. 상세는 [지원 내용 수정·휴지통·복구 계약](docs/application-management-contract.md)을 따른다. 백엔드·프론트를 구현·통합하고 실행 검증했다. 실제 로그인 브라우저 조작은 미검증이다.
- 전형·결과 직접 기록: 활성 지원 상세의 ‘전형·결과 관리’에서 `/applications/{id}/progress`로 이동한다. 개별 전형 결과는 `UNKNOWN`/`PASSED`/`FAILED`, 전체 상태는 `IN_PROGRESS`/`FINAL_PASSED`/`FINAL_FAILED`/`WITHDRAWN`이며 서류 합격이 최종 합격을 뜻하지 않는다. 실제 새 기록은 지원 완료 후에만 허용하고, 준비 중은 조회와 지원 완료 안내만 한다. 같은 면접 단계도 별도 ID로 반복 등록할 수 있다. 제거는 숨김이며 같은 등록 키 재시도로 다시 살리지 않는다. 전형 revision과 전체 상태 revision은 각각 검사하고, 지원 제출 revision은 유지한다. 상세는 [전형 단계·결과 직접 기록 계약](docs/application-progress-contract.md)을 따른다. 백엔드·프론트를 구현·통합하고 실행 검증했다. 실제 로그인 브라우저 조작은 미검증이다.
- 일정·할 일 직접 관리: 활성 지원 상세에서 `/applications/{id}/planning`으로 이동한다. 일정은 같은 지원의 선택적 전형에 여러 건 연결하고, 할 일은 지원에 여러 건 연결한다. 각각 독립 ID·상태·revision을 가지며 지원/전형의 단일 컬럼이나 JSON으로 합치지 않는다. 조회는 준비 중·지원 완료 모두 허용하고, 할 일 변경도 둘 다 허용한다. 일정의 생성·수정·숨김은 지원 완료에서만 허용한다. 연결된 전형이 숨겨져도 일정은 유지하며 `stageHidden=true`로 표시한다. 완료·시간 경과·링크 열기는 전형/전체/제출 상태를 바꾸지 않는다. 저장 시각은 UTC 마이크로초, 화면 입력·표시는 한국 시간(`Asia/Seoul`, UTC+09:00)이다. 지원 목록 상단에는 다가오는 일정 5개를 둔다. 상세는 [일정·할 일 직접 관리 계약](docs/schedules-tasks-contract.md)을 따른다. 현재 계약·V13 스키마·다가오는 일정 5개·지원별 planning 화면을 구현·통합하고 실행 검증했다. 상세 검증 결과는 인수인계를 따른다. 실제 로그인 브라우저 조작은 미검증이다. 메일에서 찾은 일정 반영·알림·달력·반복 일정·영구 삭제는 후속이다.

개인 에이전트 키트와 HTML 학습 자료는 `H:/study-agent-kit`에 분리해 보관한다. 개발 지침은 [AGENTS.md](AGENTS.md)를 따른다.

다음 작업을 이어갈 때는 [프로젝트 기준과 인수인계](docs/project-context.md)를 먼저 확인한다. 목표, 현재 상태, 미정 사항과 다음 작업 순서를 기록한다.

전체 목표와 후속 설계는 [서비스 흐름과 MVP 설계 초안](docs/service-flow.md)에 정리한다. 실제 구현·검증 상태는 [구현 대응표](docs/implementation-map.md)에서 구분한다.

전체 데이터 관계와 제약 후보는 [데이터 관계 설계 초안](docs/data-model.md)에서 검토한다. 계정·지원·파일·문항·선택·초안·확정 확장에 적용한 Flyway 마이그레이션과 나머지 목표 설계를 구분한다. 수정·휴지통·복구는 기존 `revision`/`trashed_at`을 재사용하며 새 마이그레이션은 없다. 전형·전체 결과는 V12로 `job_application`을 확장하고 `application_stage`를 추가하며, 독립 스키마에서 기존 V11 데이터 보존과 제약 검증을 통과했다. 일정·할 일은 V13으로 `application_schedule`/`review_task`를 추가하는 계약이며, 기존 V1~V12는 수정하지 않는다. V13 스키마와 화면을 구현·통합하고 실행 검증했다. 로컬 문서 추출은 V14로 `content_extraction`을 추가하고 `document_version`에 정확한 파일 식별 유일키를 둔다. 기존 V1~V13은 수정하지 않는다. V14 적용·기존 이력 보존과 추출 실행 검증을 통과했다.

포트·어댑터 책임과 외부 호출·자동 수집·트랜잭션 경계는 [아키텍처 검토 초안](docs/architecture.md)에 정리한다. 업무 경계는 검토안이며 공통 실행 기반의 실제 검증 결과는 [구현 대응표](docs/implementation-map.md)에 기록한다.

GitHub 운영과 기능별 브랜치·작업 폴더 분리는 [개발 협업 방식](docs/development-workflow.md)을 따른다.
