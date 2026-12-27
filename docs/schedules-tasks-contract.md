# 일정·할 일 직접 관리 계약 (F02, 2026-12-21)

기준은 service-flow.md의 면접 일정/확인할 일, data-model.md의 SCHEDULE/REVIEW_TASK와 application-progress-contract.md다. 기존 전형·지원·서류를 재사용한다. 일정은 같은 지원의 선택적 전형에 여러 건 연결하고, 할 일은 지원에 여러 건 연결한다. 각각 독립 식별·수명·revision·완료 조건이므로 지원/전형의 단일 컬럼이나 JSON으로 합치지 않고 V13 application_schedule/review_task로 구현한다. 기존 V1~V12는 수정하지 않는다. 메일·알림·달력·반복 일정·영구 삭제는 후속이다.

## 상태·소유권·보존

- 활성 지원의 소유자만 사용. 타인/휴지통 지원404 APPLICATION_NOT_FOUND. 같은 소유자의 다른 지원 자식도404. 읽기는 준비 중/지원 완료 모두 허용한다.
- 실제 일정 생성/수정/숨김은 SUBMITTED만, 할 일은 PREPARING/SUBMITTED 모두 허용한다. 지원 준비 중 확인할 일도 필요하다. 전체 최종 상태로 차단하지 않는다. 일정 상태 PLANNED/COMPLETED/CANCELLED, 할 일 OPEN/COMPLETED. 일정 완료/취소·시간 경과·링크 열기는 전형/전체/제출 상태를 바꾸지 않는다. 사용자가 직접 다시 PLANNED/OPEN으로 바꿀 수 있다.
- 일정 startsAt 필수 ISO offset datetime, 유효 연도0001~9999, 나노초는 마이크로초로 절삭. timeZone은 첫 버전 Asia/Seoul만. 저장은 TIMESTAMPTZ, 화면 입력/표시는 한국 시간(UTC+09:00)임을 명시한다. 과거 일정 입력도 가능하며 시간 경과로 자동 완료하지 않는다. 종료 시각/종일 일정은 이번 범위가 아니다.
- 일정 stageId는 null 또는 같은 지원/소유자의 활성 전형. 기존 연결 전형이 숨겨져도 일정은 유지·조회하며 stageHidden=true로 표시한다. 수정에서 동일 stageId 유지/연결 해제는 가능하고 새 연결/변경 대상만 활성 검사한다. 지원 행 잠금→대상 자식 순서로 기존 전형 숨김과 직렬화한다. 할 일은 전형 FK 없이 지원에 종속된다.
- 모든 변경은 부모 지원 revision/updated_at, preparation_revision, overall_revision/updated_at, 전형 revision, 제출 공고/서류/확정본을 바꾸지 않는다. 각 자식 revision만 사용한다. 숨김은 hidden_at/updated_at/revision만, 휴지통은 행을 보존하고 일반 API404, 복구 시 같은 ID로 조회한다. 숨긴 전형의 일정도 upcoming에서 빠뜨리지 않는다.
- 완료 시각 completedAt은 서버 Clock의 마이크로초 now. 새 COMPLETED 입력 또는 미완료→완료 때만 설정, 계속 COMPLETED 편집은 기존 시각 유지, PLANNED/CANCELLED/OPEN으로 변경 시 null. 생성 초기 상태도 사용자 선택 가능.

## 공통 API 규칙

기존 로그인 CurrentUser·쓰기 Origin/CSRF 유지. 요청/응답 JSON1MiB, 새 의존성/버전/환경 없음. 제목 Java.strip 후1~200 UTF-16자, 메모 Java.strip/null→빈 문자열 최대4000자. 일정 location/joinUrl/materials 각각 최대2000자, 할 일 linkUrl 최대2000자. URL은 빈 문자열 또는 절대 http/https, host 필수·userInfo 금지. 서버는 URL에 접속하지 않으며 화면은 링크 텍스트와 새 창 noopener/noreferrer만 사용한다. location/materials/notes는 일반 텍스트로 렌더링한다. joinUrl/linkUrl은 선택 필드로 null을 빈 문자열로 정규화한다.

각 목록은 Page={items,page,size,totalElements,totalPages}, page0~2147483647/size1~100 기본0/20. ASCII숫자만, 중복/빈/미지/범위 초과 쿼리400. 숨김 제외 DB count/page. 일정 starts_at ASC/id ASC, 할 일 created_at ASC/id ASC. UUID 엄격 검사. DELETE는 revision 하나만 ASCII0~Long.MAX_VALUE, CSRF는 헤더.

각 POST requestId UUID와 최초 정규화 입력 fingerprint를 불변 보관, UNIQUE(application_id,request_id). 같은 키/최초 입력이면 현재 자식을 반환(편집/숨김 후에도 부활하지 않음), 다른 최초 입력409 REQUEST_CONFLICT. 이 재시도 검사는 현재 SUBMITTED/활성 전형 검사보다 먼저이며 부모 소유/활성 검사는 항상 먼저. PUT은 숨김404, 정규화 내용 동일이면 유효 stale revision에도 그대로 반환, 실제 변경은 정확한 해당 자식 revision에서+1. DELETE 이미 숨김은 stale revision에도204, 실제 변경은 정확한 revision에서+1. revision 오버플로는409 REVISION_CONFLICT로 원자적 거부. 제목/URL/날짜/enum/필수값 누락400 INVALID_SCHEDULE/INVALID_TASK. 미존재 자식404 SCHEDULE_NOT_FOUND/TASK_NOT_FOUND, 잘못된 새 전형 참조404 STAGE_NOT_FOUND. 실제 미제출 일정 변경409 APPLICATION_NOT_SUBMITTED.

### 일정

- GET /api/applications/{applicationId}/schedules?page=0&size=20 →200 Page<ScheduleView>
- POST /api/applications/{applicationId}/schedules →201 ScheduleView. body={requestId,stageId,title,startsAt,timeZone,location,joinUrl,materials,notes,status}
- PUT /api/applications/{applicationId}/schedules/{scheduleId} →200 ScheduleView. body={revision,stageId,title,startsAt,timeZone,location,joinUrl,materials,notes,status}
- DELETE 같은 개별 경로?revision=N →204
- ScheduleView={id,applicationId,stageId,stageTitle,stageHidden,title,startsAt,timeZone,location,joinUrl,materials,notes,status,completedAt,revision,hiddenAt,createdAt,updatedAt}. stageTitle=null/stageHidden=false when stageId=null. 모든 nullable key도 반드시 포함. 시각 ISO offset strings.
- GET /api/schedules/upcoming?size=5 →200 {items:[UpcomingScheduleView],asOf}. size1~20 ASCII숫자만 유일키, 기본5. 서버 Clock 캡처1회 기준 starts_at>=asOf AND status=PLANNED AND hidden_at IS NULL AND 부모 active AND owner. starts_at ASC/id ASC LIMIT SQL, count 없음. UpcomingScheduleView는 ScheduleView 필드와 companyName/jobTitle 추가. asOf ISO offset. 응답 유실/부분 실패를0건으로 대체하지 않는다.

### 할 일

- GET /api/applications/{applicationId}/tasks?page=0&size=20 →200 Page<TaskView>
- POST /api/applications/{applicationId}/tasks →201 TaskView. body={requestId,title,linkUrl,notes,status}
- PUT /api/applications/{applicationId}/tasks/{taskId} →200 TaskView. body={revision,title,linkUrl,notes,status}
- DELETE 같은 개별 경로?revision=N →204
- TaskView={id,applicationId,title,linkUrl,notes,status,completedAt,revision,hiddenAt,createdAt,updatedAt}. nullable key 포함.

## 스키마

각 테이블 UUID PK, application_id/owner_id NOT NULL 복합FK→job_application(id,owner_id), request_id UUID NOT NULL, creation_fingerprint VARCHAR64 lowercase hex, title VARCHAR200 NOT NULL length>0, notes VARCHAR4000 NOT NULL DEFAULT '', status 허용목록 CHECK, revision BIGINT>=0 default0, completed_at nullable, created_at/updated_at NOT NULL, hidden_at nullable, UNIQUE(application_id,request_id), UNIQUE(id,application_id,owner_id). 완료 상태와 completed_at null여부 CHECK.

application_schedule 추가 stage_id UUID nullable 복합FK(stage_id,application_id,owner_id)→application_stage(id,application_id,owner_id), starts_at TIMESTAMPTZ NOT NULL CHECK UTC연도1~9999, time_zone VARCHAR32 CHECK='Asia/Seoul', location/join_url/materials VARCHAR2000 NOT NULL DEFAULT ''. review_task 추가 link_url VARCHAR2000 NOT NULL DEFAULT ''. FK RESTRICT 기본. 활성 일정 인덱스(owner_id,starts_at,id) WHERE hidden_at IS NULL AND status='PLANNED', 지원별 일정(application_id,starts_at,id) WHERE hidden_at IS NULL. 할 일 지원별(application_id,created_at,id) WHERE hidden_at IS NULL.

## 화면·분담·검증

2026-12-28 브라우저 추가 검증: `node scripts/check-planning-browser.mjs`14조건 PASS/FAIL0/종료0. 합성 API에서 준비 중 할 일 허용/일정 차단,등록·완료·한국 시각/독립 revision,타 영역 미저장 입력 보존,400 뒤 정확 재시도,숨김 취소/확인·재조회·잘못된 URL 차단을 확인했다. 실제 Google/DB 영속·메일 연동을 대체하지 않는다. [시연 범위](demo-validation.md) 참조.

지원 상세에서 /applications/{id}/planning 진입. 일정과 할 일 각각 등록/목록/편집/완료/숨김 제공, 일정 준비중 읽기전용 안내·할 일 허용. 페이지 URL schedulePage/taskPage 각각 엄격 파싱. 기존 stage page API를 이용해 전형 선택 목록을 끝까지 페이지 조회(하드코딩100개 절단 금지). 연결된 숨김 전형은 기존 연결로 표시/유지 가능. 저장 실패/409는 입력/revision 유지, 명시적 최신 조회는 미저장 입력 폐기 확인·조회 실패 시 보존. 다른 영역 저장이 미저장 입력을 덮지 않는다. 미해결 등록 requestId+입력은 같은 지원의 재조회/페이지 이동에도 유지하고 수정/확정된 명령/지원 변경 시에만 교체. abort/세대와 pending 초기화로 늦은 응답/페이지 전환을 처리한다. 목록/상세의 공고·제출 서류 링크 유지. 지원 목록 상단 다가오는 일정5개, 회사/전형/일시/상세 링크·실패/로그인/빈 목록 구분. 기존 필터/목록 실패와 별도 상태.

루트: 공통계약/V13·통합 검토·결합/마이그레이션/runtime·인수인계/Git. Cursor API: backend planning 모듈/테스트만, UI: frontend만, 문서: README/API/모델/개발/대응표만. 기존 progress/applications 모듈 리팩터링 금지. 실제PG 소유/동일부모·일정미제출·할일준비중·단계숨김 후 유지·시간/완료 독립·재시도/동시성·revision·DB페이지·upcoming경계, MVC CSRF, 이전 제출보존/휴지통복구, V12→V13기존행 보존/제약을 검증한다. 구현/검증 결과는 실행 후 인수인계에만 실제로 기록한다.
