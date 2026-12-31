# 첫 사용자 흐름 API 계약 초안

로컬 PDF/DOCX 문서 텍스트 추출 API는 [로컬 문서 추출 구현 계약](local-document-extraction-contract.md)을 따른다. 백엔드 경로·작업 저장은 코드에 있으며 화면·BFF 통합과 실행 검증을 완료했다. 캡처 판독 API는 [통합 설계](content-extraction-plan.md#api-통합안)의 후속이며, 제공자 미구성 상태의 자동 판독을 사용 가능한 것으로 표시하지 않는다. `automaticExtractionAvailable`는 `false`를 유지한다.

작성: 2026-12-19, 갱신: 2026-12-21. 대상은 F01/F06의 공고 정보 확인 → 준비 중 저장 → 목록·상세 재조회다. 공고 추출·후보 확인, 내부 계정 연결, 지원 등록·목록·상세 API와 화면·물리 스키마를 구현했다. 이후 제출 확인·파일·문항 준비·기본 문서 선택·직접 작성 초안 API도 연결했다. 자기소개서 확정·fork·복사와 제출본의 확정본 연결은 [확정·복사·제출본 연결 계약](letter-confirmation-contract.md)을 따르며, letters 백엔드와 프론트를 구현·통합했다. 실행 검증 범위는 인수인계를 따른다. 지원 목록의 마감 정렬·필터는 [지원 목록 계약](application-list-contract.md)을 따르며, 백엔드·프론트 통합과 실행 검증을 완료했다. 실제 로그인 브라우저 조작은 미검증이다. 지원 내용 수정·휴지통·복구는 [지원 내용 수정·휴지통·복구 계약](application-management-contract.md)을 따르며, 기존 V1~V11의 `revision`/`trashed_at`을 재사용한다. 백엔드·프론트를 구현·통합하고 실행 검증했다. 실제 로그인 브라우저 조작은 미검증이다. 전형 단계·결과 직접 기록은 [전형 단계·결과 직접 기록 계약](application-progress-contract.md)과 V12를 따르며, 백엔드·프론트를 구현·통합하고 실행 검증했다. 실제 로그인 브라우저 조작은 미검증이다. 일정·할 일 직접 관리는 [일정·할 일 직접 관리 계약](schedules-tasks-contract.md)과 V13을 따른다. 현재 계약·V13 스키마·다가오는 일정 5개·지원별 planning 화면을 구현·통합하고 실행 검증했다. 상세 검증 결과는 인수인계를 따른다. 실제 로그인 브라우저 조작은 미검증이다. 실제 Google 로그인과 사람인 조회는 외부 설정 후 검증한다. [서비스 흐름](service-flow.md)과 [데이터 모델](data-model.md)을 기준으로 구현 계약과 후속 검토안을 구분한다.

## 1. 실행 주체와 저장 경계

- 소유자는 서버가 확인한 로그인 이용자로 결정한다. 요청 JSON의 `ownerId`로 소유자를 지정하지 않는다. 로그인 제공자는 Google로 확정했다. 세션·계정 연결·요청 전달의 구현 기본안은 [로그인 계약](authentication.md)을 따른다.
- 공고 추출은 확인할 후보를 만들며 지원 건을 저장하지 않는다. 저장은 사용자가 확인·보완한 입력으로 별도 수행한다.
- 준비 중 저장은 회사·모집명·마감 정보 등을 원자적으로 저장하고 생성한 지원 상세를 반환한다. 저장 실패 시 화면 입력을 유지하며 지원 준비/목록으로 이동하지 않는다.
- ‘저장’과 ‘저장하고 지원 준비’는 같은 등록 API를 사용한다. 성공 후 이동할 화면만 다르다. 둘 다 제출 상태는 준비 중이다.
- 공고 URL이 같다는 이유로 별도 지원 건 생성을 금지하지 않는다. 동일 주소 안내와 등록 요청 자체의 재전송 방지는 별도로 다룬다.

## 2. 경로와 결과

`/api`는 백엔드 업무 API의 공통 접두사 제안이다. 기존 준비 상태 엔드포인트와 혼동하지 않는다. 브라우저에서 백엔드로 요청을 전달할 방식은 인증 계약과 함께 정한다.

| 요청 | 입력/조회 조건 | 성공 결과 | 주요 실패 |
|---|---|---|---|
| `POST /api/job-extractions` | `sourceUrl` | 200, 추출 후보·출처·누락 항목·사용자 확인 필요 여부 | 주소 형식 오류, 미지원 사이트, 외부 접근/분석 실패 |
| `POST /api/applications` | 아래 등록 정보 | 201, `Location: /api/applications/{id}`, 저장한 상세 | 필수 입력/마감 형식 오류, 미인증, 저장 실패 |
| `GET /api/applications` | 제출 상태·정렬·마감 필터·페이지·크기. 상세는 [지원 목록 계약](application-list-contract.md) | 200, 본인 지원 요약과 페이지 정보 | 잘못된 필터/정렬/페이지, 미인증 |
| `GET /api/applications/{id}` | 서버 발급 지원 ID | 200, 본인 지원 상세·수정 버전 | 미인증, 미존재/타인/휴지통 대상 |
| `PUT /api/applications/{id}` | 현재 수정 가능 필드 전체와 `revision`. 상세는 [지원 내용 수정·휴지통·복구 계약](application-management-contract.md) | 200, 기존 `ApplicationView` | 잘못된 입력, 미인증, 미존재/타인/휴지통, revision 충돌 |
| `DELETE /api/applications/{id}?revision=N` | ASCII 정수 `revision` 키 1개 | 204, 휴지통 이동 | 잘못된 쿼리, 미인증, 미존재/타인, 활성 지원의 revision 충돌 |
| `POST /api/applications/{id}/restore` | `{revision}` | 200, 기존 `ApplicationView` | 잘못된 입력, 미인증, 미존재/타인, revision 충돌 |
| `GET /api/applications/trash` | `page`/`size`만. 상세는 수정·휴지통 계약 | 200, 휴지통 요약과 페이지 정보 | 잘못된 페이지/크기, 미인증 |
| `GET /api/applications/{id}/progress` | 서버 발급 지원 ID. 상세는 [전형 단계·결과 직접 기록 계약](application-progress-contract.md) | 200, `ProgressView` | 미인증, 미존재/타인/휴지통 대상 |
| `PUT /api/applications/{id}/progress` | `{revision,overallStatus}`. `revision`은 `overall_revision` | 200, `ProgressView` | 잘못된 입력, 미인증, 미존재/타인/휴지통, 준비 중, revision 충돌 |
| `GET /api/applications/{id}/stages` | `page`/`size`만. 활성 전형만 `position` ASC/`id` ASC | 200, `Page<StageView>` | 잘못된 페이지/크기, 미인증, 미존재/타인/휴지통 |
| `POST /api/applications/{id}/stages` | `{requestId,kind,title,result}` | 201, `StageView` | 잘못된 입력, 미인증, 미존재/타인/휴지통, 준비 중, 요청 키 충돌 |
| `PUT /api/applications/{id}/stages/{stageId}` | `{revision,kind,title,result}`. `revision`은 전형 revision | 200, `StageView` | 잘못된 입력, 미인증, 미존재/타인/다른 지원/숨긴 전형, 준비 중, revision 충돌 |
| `DELETE /api/applications/{id}/stages/{stageId}?revision=N` | ASCII 정수 `revision` 키 1개 | 204, 숨김 | 잘못된 쿼리, 미인증, 미존재/타인/다른 지원, 준비 중, revision 충돌 |
| `GET /api/applications/{applicationId}/schedules` | `page`/`size`만. 활성 일정만 `starts_at` ASC/`id` ASC. 상세는 [일정·할 일 직접 관리 계약](schedules-tasks-contract.md) | 200, `Page<ScheduleView>` | 잘못된 페이지/크기, 미인증, 미존재/타인/휴지통 |
| `POST /api/applications/{applicationId}/schedules` | `{requestId,stageId,title,startsAt,timeZone,location,joinUrl,materials,notes,status}` | 201, `ScheduleView` | 잘못된 입력, 미인증, 미존재/타인/휴지통, 준비 중, 요청 키 충돌, 잘못된 새 전형 |
| `PUT /api/applications/{applicationId}/schedules/{scheduleId}` | `{revision,stageId,title,startsAt,timeZone,location,joinUrl,materials,notes,status}` | 200, `ScheduleView` | 잘못된 입력, 미인증, 미존재/타인/다른 지원/숨긴 일정, 준비 중, revision 충돌, 잘못된 새 전형 |
| `DELETE /api/applications/{applicationId}/schedules/{scheduleId}?revision=N` | ASCII 정수 `revision` 키 1개 | 204, 숨김 | 잘못된 쿼리, 미인증, 미존재/타인/다른 지원, 준비 중, revision 충돌 |
| `GET /api/schedules/upcoming` | `size`만. 기본 5, 범위 1~20. `starts_at>=asOf`·`PLANNED`·활성·부모 활성·소유자 | 200, `{items,asOf}` | 잘못된 크기, 미인증 |
| `GET /api/applications/{applicationId}/tasks` | `page`/`size`만. 활성 할 일만 `created_at` ASC/`id` ASC | 200, `Page<TaskView>` | 잘못된 페이지/크기, 미인증, 미존재/타인/휴지통 |
| `POST /api/applications/{applicationId}/tasks` | `{requestId,title,linkUrl,notes,status}` | 201, `TaskView` | 잘못된 입력, 미인증, 미존재/타인/휴지통, 요청 키 충돌 |
| `PUT /api/applications/{applicationId}/tasks/{taskId}` | `{revision,title,linkUrl,notes,status}` | 200, `TaskView` | 잘못된 입력, 미인증, 미존재/타인/다른 지원/숨긴 할 일, revision 충돌 |
| `DELETE /api/applications/{applicationId}/tasks/{taskId}?revision=N` | ASCII 정수 `revision` 키 1개 | 204, 숨김 | 잘못된 쿼리, 미인증, 미존재/타인/다른 지원, revision 충돌 |

위 표의 수정·휴지통·복구 네 경로는 [지원 내용 수정·휴지통·복구 계약](application-management-contract.md)을 따르며, 백엔드·프론트를 구현·통합하고 실행 검증했다. 실제 로그인 브라우저 조작은 미검증이다. 전형·전체 결과 경로는 [전형 단계·결과 직접 기록 계약](application-progress-contract.md)을 따르며, 백엔드·프론트를 구현·통합하고 실행 검증했다. 실제 로그인 브라우저 조작은 미검증이다. 일정·할 일 경로는 [일정·할 일 직접 관리 계약](schedules-tasks-contract.md)을 따르며, 계약에 따라 스키마·화면을 구현·통합하고 실행 검증했다. 상세 검증 결과는 인수인계를 따른다. 실제 로그인 브라우저 조작은 미검증이다.

ID는 클라이언트가 해석하지 않는 문자열로 다룬다. 지원·내부 소유자는 UUID이며 외부 로그인 식별자를 직접 소유자로 쓰지 않는다. 물리 PK/FK와 신뢰된 계정 매핑을 구현했고 목록·상세의 소유 범위와 휴지통 제외를 서버에서 검사한다.

목록의 `items`는 `id`, `companyName`, `postingTitle`, `deadline`, `submissionStatus`, nullable `submittedOn`, `revision`, `createdAt`, `updatedAt` 요약이다. `sourceUrl`, `jobDescription`, `qualifications`, `memo`, nullable `submittedPosting`은 상세 조회와 저장/제출 확인 응답에서 제공한다. 목록에 본문을 반복 전송해 프록시 응답 제한을 초과하지 않도록 분리했다. 목록은 영속성 어댑터에서 JDBC 요약 projection을 사용하며 본문 컬럼을 읽지 않는다. 상세·저장은 기존 JPA를 유지한다.

## 사람인 최초 지원 범위 (2026-12-19)

- 사용자가 최초 공고 사이트를 사람인으로 확정했다. 데스크톱 `/zf_user/jobs/relay/view?rec_idx=...`와 모바일 `/job-search/view?rec_idx=...` 직접 공고 주소부터 지원한다. 단축 주소·다른 사이트·다른 경로는 아직 지원하지 않는다.
- `SaraminPostingUrl`은 허용 호스트·경로·단일 양수 공고 번호(최대 20자리), 주소 길이(최대 4096자)를 검증한다. 사용자 정보·명시적 포트·중복 번호는 거부하고 추적 파라미터·fragment를 제외한 HTTPS 데스크톱 주소로 정규화한다. 이 클래스 자체는 네트워크에 접근하지 않는다.
- 조회 코드는 사용자 주소를 직접 fetch하지 않고 고정된 사람인 공식 `https://oapi.saramin.co.kr/job-search`에 검증한 공고 번호를 전달한다. 실제 조회에는 별도 발급받은 access-key가 필요하며 비밀값을 저장소나 채팅에 넣지 않는다. HTTP 어댑터와 추출 API는 구현했고 합성/로컬 HTTP로 검증했다. 실제 사람인 조회 성공은 아직 검증하지 않았다.
- 공식 API의 기업명·제목·마감·진행 여부를 후보로 매핑한다. 상세 업무·자격 요건 본문은 공식 출력 항목에 없으므로 누락을 표시하고 사용자 보완을 받는다. 학력·직무 코드에서 본문을 만들어내지 않는다.
- 마감 유형 1은 유효한 expiration-timestamp가 있을 때 실제 마감 시각, 3은 상시로 매핑한다. 2(채용시)·4(수시)는 현재 모델에서 UNKNOWN과 원래 안내 문구를 함께 제공한다. 비정기 유형의 먼 미래 timestamp를 실제 마감으로 사용하지 않는다. `active=0`은 공고 종료 여부이며 임의의 마감 시각으로 바꾸지 않는다.
- 키 미설정·일일 한도 초과·공고 미발견·응답 오류는 성공이나 빈 공고로 바꾸지 않고 보완/재시도 안내를 제공한다. 원본 provider 오류나 access-key가 포함된 URL을 노출하지 않는다. 공고 조회는 지원 건 저장이나 지원 완료를 의미하지 않는다.

근거: [공고 번호 검색 공식 명세](https://oapi.saramin.co.kr/guide/job-search-id), [키 발급 안내](https://oapi.saramin.co.kr/guide/1). 실제 키 발급·서비스 이용 신청·실제 공고 조회는 수행하지 않았다.

## 3. 등록 정보

### 병렬 구현 공통 계약 (2026-12-20)

공고 후보 조회는 공개 공고 메타데이터만 다루며 개인 지원 건을 저장하지 않는다. 브라우저는 같은 출처의 Next.js 경로를 통해 백엔드로 요청한다. 백엔드의 세션·CSRF 검사를 유지하고 프록시에서도 쿠키와 CSRF 헤더를 필요한 경로에만 전달한다.

- `GET /api/auth/status`: `{ "googleConfigured": false }` 형태로 로그인 설정 준비 여부를 알려준다.
- `GET /api/auth/csrf`: `{ "token": "...", "headerName": "X-CSRF-TOKEN" }`. 응답 세션 쿠키를 보존하고 POST에 반환된 헤더를 붙인다.
- `GET /api/auth/session`: 미인증 401, 인증 시 표시용 정보만 반환한다. Google 계정 식별자를 지원 소유자 UUID로 대신 사용하지 않는다.
- `POST /api/auth/logout`: 유효 CSRF가 있는 경우 서비스 세션을 종료한다. Gmail 연결 해제와 다르다.
- `POST /api/job-extractions` 요청: `{ "sourceUrl": "https://www.saramin.co.kr/zf_user/jobs/relay/view?rec_idx=12345" }`.
- 성공 응답 필드: `sourceUrl`, nullable `companyName`, `postingTitle`, `jobDescription`, `qualifications`, `deadline`, nullable `active`, `deadlineLabel`, `missingFields`, `warnings`, `reviewRequired: true`. `deadline`은 기존 DATE/DATE_TIME/OPEN/UNKNOWN 계약을 따른다. `missingFields`에는 해당 필드 이름을 사용한다.
- 실패 응답은 `application/problem+json`의 `status`, `code`, `detail`을 사용한다. 주소 오류 `INVALID_SOURCE_URL`(400), 키 미설정 `PROVIDER_NOT_CONFIGURED`(503), 외부 실패 `PROVIDER_UNAVAILABLE`(502), 한도 초과 `PROVIDER_RATE_LIMITED`(503), 공고 없음 `POSTING_NOT_FOUND`(404), 잘못된 응답 `INVALID_PROVIDER_RESPONSE`(502). 인증/CSRF 오류는 보안 어댑터에서 별도 처리한다.

현재 화면은 조회한 후보를 수정·보완하고 로그인한 소유자의 지원 건으로 저장한다. 성공 응답 전에는 저장 완료로 안내하지 않으며, 입력값을 브라우저 영구 저장소에 보관하지 않는다.

| 필드 | 입력 규칙 제안 |
|---|---|
| `requestId` | 필수 UUID. 같은 등록 시도 재전송에 유지하고 입력을 바꾼 새 시도에는 새 값 사용. 지원 ID·ownerId와 다름 |
| `companyName` | 필수, 앞뒤 공백 제거 후 1~200자 |
| `postingTitle` | 필수, 앞뒤 공백 제거 후 1~300자 |
| `sourceUrl` | 수동 등록은 선택. 있으면 허용한 HTTP/HTTPS 주소 형식. 등록 API 자체는 해당 주소에 접근하지 않음 |
| `jobDescription`, `qualifications` | 선택, 추출 후보를 사용자 확인 후 수정한 일반 텍스트 |
| `deadline` | 마감 유형과 해당 값. 없으면 마감일 미확인으로 처리하며 상시로 추정하지 않음 |
| `memo` | 선택, 사용자 메모 |

필드별 최대 길이·전체 요청 크기는 상세 구현에서 일관되게 제한한다. HTML/스크립트를 실행하는 입력 형식으로 다루지 않는다. `id`, `ownerId`, 제출 상태, 지원일, 생성/수정 시각, 수정 버전은 등록 요청으로 설정하지 않고 서버가 관리한다.

마감 입력 예시:

```json
{"kind":"DATE","date":"2027-01-15"}
```

```json
{"kind":"DATE_TIME","closesAt":"2027-01-15T18:00:00+09:00"}
```

```json
{"kind":"OPEN"}
```

```json
{"kind":"UNKNOWN"}
```

유형별 값은 서로 섞지 않는다. `DATE_TIME`에는 시간대 offset을 포함하고 날짜만 있는 입력에서 임의로 23:59를 생성하지 않는다. 추출 결과에 마감이 없으면 사용자 보완 경로를 제공한다.

응답의 제출 상태 코드는 `PREPARING`(준비 중), 실제 제출 확인 이후는 `SUBMITTED`(지원 완료)다. 공고 추출·자기소개서 확정·복사는 제출 상태를 바꾸지 않는다. 등록 응답에는 저장한 공고 정보·제출 상태·수정 버전·생성/수정 시각을 포함한다.

## 4. 조회·오류·재시도

- GET `/api/applications`의 선택 쿼리 `q`로 회사명 또는 공고 제목을 부분 검색한다. 앞뒤 공백을 제거한 뒤 최대 100자를 허용한다. 중복·빈 값·제어문자는 400이다. 검색어는 목록 URL에 남는다.
- 목록은 `page=0`, `size=20`, 최대100이며 응답은 `{items,page,size,totalElements,totalPages}`다. 기존 API 호환을 위해 쿼리 생략 기본값은 `submissionStatus=ALL`, `sort=NEWEST`, `deadline=ALL`이고, NEWEST는 생성 시각 내림차순·ID 오름차순이다. `/applications` 화면 기본값은 `PREPARING`·`DEADLINE`·`ALL`·`page=0`이다. API와 화면 기본값이 다른 이유는 기존 호출을 유지하면서 준비 중 공고를 마감 가까운 순으로 보여 주기 위해서다. 마감 정렬·필터·한국 시간 그룹은 [지원 목록 계약](application-list-contract.md)을 따르며, 백엔드·프론트 통합과 실행 검증을 완료했다. 실제 로그인 브라우저 조작은 미검증이다.
- 미인증은 401, 입력 오류는 400, 미존재/타인/휴지통의 일반 상세 조회는 404를 제안한다. 조회 실패를 빈 목록이나 성공 응답으로 바꾸지 않는다.
- 오류 응답은 상태·안정적인 오류 코드·안내 문구·필드 오류를 공유하고 내부 예외·SQL·자격 증명을 노출하지 않는다. 구체적인 Problem Details 사용/추가 필드 형식은 공통 오류 계약에서 고정한다.
- 저장 응답 유실은 미저장을 뜻하지 않는다. UI는 연속 클릭을 막고 같은 입력의 재시도에 requestId를 유지한다. `(owner_id,request_id)`와 불변 fingerprint로 재시도를 판별한다. 동일 입력은 같은 지원 ID와 현재 상세를201로 반환하고 다른 입력은409 `REQUEST_CONFLICT`다. 변경 후 현재 값을 반환하며 과거 응답 전체를 복제한 저장소는 두지 않는다. 수정 후에도 원래 등록 입력 지문과 비교한다. 휴지통 지원의 등록 키 재시도는 정상 상세를 반환하지 않고 404다. 별도 URL 유일성은 없다. 키는 지원 행에 보존하고 자동 TTL은 없으며 영구 삭제 후 재전송 정책은 삭제 기능 구현 시 정한다.
- 추출 실패는 미지원/접근 실패/분석 실패와 부분 누락을 구분한다. 확인한 후보 값이 없는데 생성 성공으로 표현하지 않는다. 직접 입력으로 저장 흐름을 이어갈 수 있다.

## 5. 현재 검증 범위와 다음 항목

### 실제 제출 확인 계약 (F02, 2026-12-20)

`POST /api/applications/{id}/submission`은 로그인한 소유자가 실제 제출을 확인하는 명령이다. 채용 사이트에 서류를 전송하지 않으며 서류 보관 여부와 별개다. 본문은 `{ "submittedOn": "2026-12-20", "revision": 0 }`이다. 날짜와 현재 revision이 필수이며 미래 날짜(Asia/Seoul 기준)는 거부한다.

- 처음 확인은 현재 revision과 같아야 하며 제출 상태·지원일·당시 회사/모집명/주소/업무/요건을 같은 트랜잭션으로 고정한다. revision은1회 증가하고200 상세를 반환한다.
- 같은 지원·같은 제출일 재전송은 이전 revision이어도 현재 상세를 반환하고 시각/revision/제출 당시 정보를 다시 바꾸지 않는다. 다른 제출일은409 `SUBMISSION_CONFLICT`이며 별도 정정 기능 없이 덮어쓰지 않는다.
- 아직 준비 중인데 revision이 다르면409 `REVISION_CONFLICT`, 잘못된 입력/미래 날짜는400 `INVALID_SUBMISSION`, 타인/미존재/휴지통은404다. 미인증·CSRF 검사는 기존과 같다.
- 목록/상세에는 nullable `submittedOn`을 추가한다. 상세의 nullable `submittedPosting`은 당시 공고5개 필드이며 목록에는 본문을 추가하지 않는다. 과거 제출 상태에 원본 스냅샷이 없으면 현재 값으로 추정해 채우지 않는다.
- 실제 제출 서류의 파일 보관은 [파일·문서 계약](document-contract.md)으로 연결했다. 제출 확인 이후 같은 지원의 확정 자기소개서도 제출본으로 연결할 수 있으며, 상세는 아래 확정·제출본 절과 [확정·복사·제출본 연결 계약](letter-confirmation-contract.md)을 따른다. 제출일 정정은 후속이다. 제출 확인 UI는 별도 날짜와 실제 제출 체크를 받고 서버 성공 응답 후에만 지원 완료로 표시한다. 확정·복사·제출본 연결은 지원 상태를 바꾸지 않는다.

1. Google OAuth 설정 후 실제 브라우저 로그인·취소·로그아웃을 검증한다. 테스트의 신뢰된 principal 주입은 Google 검증을 대신하지 않는다.
2. 사람인 키 설정 후 실제 공고 조회와 누락 안내를 검증한다. 공개 메타데이터 추출과 내 지원 저장은 별개다.
3. 실제 제출 확인은 아래 계약으로 구현했다. 지원 내용 수정·휴지통·복구는 [지원 내용 수정·휴지통·복구 계약](application-management-contract.md)을 따르며, 백엔드·프론트를 구현·통합하고 실행 검증했다. 실제 로그인 브라우저 조작은 미검증이다. 전형 단계·결과 직접 기록은 [전형 단계·결과 직접 기록 계약](application-progress-contract.md)을 따르며, 백엔드·프론트를 구현·통합하고 실행 검증했다. 실제 로그인 브라우저 조작은 미검증이다. 일정·할 일 직접 관리는 [일정·할 일 직접 관리 계약](schedules-tasks-contract.md)과 V13을 따른다. 현재 계약·V13 스키마·다가오는 일정 5개·지원별 planning 화면을 구현·통합하고 실행 검증했다. 상세 검증 결과는 인수인계를 따른다. 실제 로그인 브라우저 조작은 미검증이다. 제출일 정정·영구 삭제·휴지통 자동 비우기·메일 일정 반영·알림·달력·반복 일정은 후속이다. 마감 정렬·필터는 [지원 목록 계약](application-list-contract.md)으로 정했고, 백엔드·프론트 통합과 실행 검증을 완료했다. 실제 로그인 브라우저 조작은 미검증이다. 제출 확인의 낙관적 잠금이 수정·휴지통·전형·일정 API 검증까지 대신하지 않는다.
4. PDF/DOCX 업로드·기본 문서 버전·지원별 실제 제출 파일 보관은 [별도 계약](document-contract.md)에 구현했다. 문항 캡처·직접 입력은 [문항 준비 계약](preparation-contract.md), 기본 문서 선택·직접 작성 초안은 [문서 선택·초안 계약](letter-draft-contract.md)에 연결했다. 자기소개서 확정·복사·제출본 연결은 [확정 계약](letter-confirmation-contract.md)을 따르며 letters 백엔드·프론트를 구현·통합했으며 상세 검증은 인수인계를 따른다. 로컬 문서 텍스트 추출은 [로컬 문서 추출 구현 계약](local-document-extraction-contract.md)을 따르며 백엔드 API·파서·V14 코드가 있다. 화면까지 통합하고 실행 검증했다. 실제 로그인 브라우저 조작은 미검증이다. 캡처 OCR·AI 자기소개서·Gmail은 후속이다. 고급 편집기·자동 제출은 기존 후속 목록을 유지한다.

이전 파일 보관 확장 검증: 백엔드 전체108건과 bootJar, 프론트38건과 lint/typecheck/build를 통과했다. 실제 PostgreSQL·임시 비공개 파일 저장소·보안 필터/컨트롤러에서 원래 제출 파일의 교체/숨김 후 보존, 재시도·동시성·미인증·CSRF·타인404·실패 보상을 확인했다. 이 수치는 당시 결과이며 이후 기능의 최신 검증을 대신하지 않는다. 최신 결과는 [인수인계](project-context.md)에 기록한다. 실제 Google·사람인·브라우저 조작 성공은 아직 검증하지 않았다.

## F07 문항 준비 확장 (2026-12-21)

`GET /api/applications/{id}/preparation`, `POST .../captures`, `DELETE .../captures/{captureId}?revision=N`, `PUT .../questions`를 연결했다. 상세 DTO/상한/준비 중·읽기 전용/재시도·소유권 규칙은 [문항 준비 계약](preparation-contract.md)을 기준으로 한다. 준비 JSON 요청/응답은1MiB이며 기존 다른 JSON 제한은 유지한다. 준비 편집은 지원 제출 revision·상태·당시 공고를 바꾸지 않는다. 기본 문서 등록/실제 제출 파일은 PDF/DOCX만, 캡처는 PNG/JPEG 구현 기본값을 사용한다. 실제 이미지 판독 API는 아직 없다. 기본 문서 선택과 직접 작성 초안은 아래 절에 연결했다. 최신 검증 결과는 인수인계에 기록한다.

## F07 기본 문서 선택·직접 작성 초안 (2026-12-21)

상세 입력·재시도·충돌 규칙은 [문서 선택·초안 계약](letter-draft-contract.md)을 따른다. 로그인·서버 소유자, 쓰기 CSRF/Origin은 기존과 같다. 기존 `PreparationView`는 바꾸지 않는다.

| 요청 | 성공 | 주요 실패 |
|---|---|---|
| `GET /api/applications/{id}/preparation/sources` | 200 `SourceSelectionView` | 미인증, 타인/휴지통404 |
| `PUT /api/applications/{id}/preparation/sources` | 200, 역할별 특정 버전 선택 저장 | 400 `INVALID_SOURCE_SELECTION`, 404, 409 `REVISION_CONFLICT`/`PREPARATION_CLOSED` |
| `GET /api/applications/{applicationId}/letters?page=0&size=20` | 200 요약 페이지, 긴 본문 제외 | 잘못된 페이지400, 404 |
| `POST /api/applications/{applicationId}/letters` | 201 `LetterView`, 빈 답변 DRAFT/MANUAL | 409 `QUESTIONS_NOT_CONFIRMED`/`REQUEST_CONFLICT`/`REVISION_CONFLICT`/`PREPARATION_CLOSED` |
| `GET /api/applications/{applicationId}/letters/{letterId}` | 200, 고정 공고·입력·답변 | 타 지원/타인/미존재404 `LETTER_NOT_FOUND` |
| `PUT /api/applications/{applicationId}/letters/{letterId}/answers` | 200, 초안 답변 중간 저장 | 400 `INVALID_LETTER`, 409 초안 revision 충돌 |

선택 GET의 `revision`은 기존 `preparation_revision`이다. PUT은 역할별 최대1개, 전체0~2개이며 빠진 역할은 해제한다. 현재 선택과 같으면 오래된 revision이나 SUBMITTED에서도 변경 없이 현재 값을 반환한다. 실제 변경은 준비 중+정확한 준비 revision이 필요하고, 지원 행 잠금 아래 선택을 원자 교체한 뒤 준비 revision만1회 올린다. 지원 제출 revision·상태·당시 공고는 유지한다. 새 선택은 소유한 보이는 기본 문서의 같은 종류·READY PDF/DOCX만 허용한다. 문서를 나중에 교체해도 선택 버전은 자동으로 바뀌지 않는다. 숨긴 문서의 기존 선택은 `inLibrary=false`로 유지·다운로드할 수 있고, 숨긴 문서의 새 버전 선택은404다.

초안 생성은 준비 중+정확한 준비 revision과 활성 문항1~30개 전부 확인이 필요하다. 문서 선택은0~2개여도 된다. 같은 트랜잭션에서 현재 공고5개 필드, 문항 문구/순서/제한, 선택한 정확한 문서 버전과 당시 표시명을 고정하고 답변은 빈 문자열로 둔다. `(application_id, request_id)`가 같고 준비 revision도 같으면 기존 초안을 반환하며, 이후 문항/선택/공고가 바뀌어도 새 스냅샷을 만들지 않는다. 같은 키에 다른 준비 revision은409다. 생성은 지원 제출/준비 revision을 바꾸지 않는다.

답변 PUT은 스냅샷 문항 ID 전체와 같고 중복이 없어야 한다. 빈 문자열을 허용하고 문항당 최대20000자다. CRLF/CR은 LF로 맞추고 나머지 공백은 보존한다. 같은 답변이면 오래된 초안 revision이나 SUBMITTED에서도 현재 값을 반환한다. 실제 변경은 준비 중+현재 초안 revision이 필요하고, 지원 행→초안 행 순서로 잠근 뒤 답변과 초안 revision만 갱신한다. 고정 공고·문항·문서 참조와 지원 제출/준비 revision은 유지한다. 중간 저장은 공고별 글자/바이트 제한 초과도 허용한다.

화면 경로는 `/applications/{id}/preparation/sources`, `/applications/{id}/letters`, `/applications/{id}/letters/{letterId}`다. 선택 JSON은 준비와 같이1MiB, 초안 JSON은8MiB로 중계하고 다른 경로의 기존 제한은 유지한다. 백엔드 초안 요청도8MiB를 넘으면 거부한다. AI 공급자·자동 문항 판독 API는 아직 없다. 로컬 문서 텍스트 추출 API는 아래 절과 [로컬 문서 추출 구현 계약](local-document-extraction-contract.md)을 따른다. 확정·fork·복사와 제출본의 확정본 연결은 아래 절을 따른다. 이전 선택·초안 확장의 검증 결과는 인수인계에 기록한다.

## F07/F08 자기소개서 확정·복사·제출본 연결 (2026-12-21)

상세 입력·재시도·글자 수·클립보드·제출본 규칙은 [확정·복사·제출본 연결 계약](letter-confirmation-contract.md)을 따른다. 로그인·서버 소유자, 쓰기 CSRF/Origin, 초안 JSON 8MiB는 기존과 같다. 확정·fork·복사는 지원 제출 revision·준비 revision·지원 상태를 바꾸지 않으며 채용 사이트에 전송하지 않는다. 이 절의 letters 백엔드와 프론트를 구현·통합했다. 실행 검증 범위는 인수인계를 따른다.

`LetterView`/`LetterSummary`는 기존 필드에 `status` DRAFT|CONFIRMED, `confirmedAt`(DRAFT는 null, CONFIRMED는 시각), `parentLetterId`(일반 초안은 null, 확정본에서 만든 초안은 원본 UUID)를 추가한다. 기존 공고·문항·입력 스냅샷은 유지한다.

| 요청 | 성공 | 주요 실패 |
|---|---|---|
| `POST /api/applications/{applicationId}/letters/{letterId}/confirmation` | 200, 답변 저장과 CONFIRMED를 한 트랜잭션으로 고정 | 400 `INVALID_LETTER`, 409 `ANSWER_LIMIT_EXCEEDED`/`LETTER_CONFIRMED`/`REVISION_CONFLICT`/`PREPARATION_CLOSED` |
| `POST /api/applications/{applicationId}/letters/{letterId}/fork` | 201, 원본 고정 입력을 복사한 새 DRAFT | 409 `LETTER_NOT_CONFIRMED`/`REQUEST_CONFLICT`/`PREPARATION_CLOSED` |
| `POST /api/applications/{id}/submitted-documents`에 `letterVersionId` | 201, 파일 버전 또는 확정 자기소개서 중 하나 | 400, 404 `LETTER_NOT_FOUND`, 409 `LETTER_NOT_CONFIRMED`/`SUBMITTED_DOCUMENT_EXISTS`/`APPLICATION_NOT_SUBMITTED` |

확정 본문은 `{revision,answers:[{questionId,text}],reviewed:true}`다. 답변 정규화·전체 문항 ID·길이/제어문자 검사는 중간 저장과 같다. 모든 답변은 공백만으로 비어 있으면 안 되고, 답변 검토 값은 true여야 한다. 지원 PREPARING·초안 DRAFT·정확한 revision에서 답변 전체 저장, CONFIRMED, `confirmedAt`, 초안 revision 1회 증가를 한 트랜잭션으로 처리한다. 이미 CONFIRMED이고 정규화 답변이 같으면 오래된 revision이나 SUBMITTED에서도 기존 결과를 반환한다. 다른 답변이면 409 `LETTER_CONFIRMED`다. 확정본의 답변 PUT은 같은 답변 재시도만 허용한다. 확정 실패는 답변까지 전부 롤백한다. 잠금 순서는 지원→초안이다.

이 앱의 문자 수는 Unicode code point 개수다. 공백 제외는 Unicode White_Space 집합을 제거한다. CHARACTERS이며 공백 기준 INCLUDED/EXCLUDED가 알려진 문항은 이 정의로 제한 초과를 검사한다. 중간 저장은 초과를 허용하고 확정은 초과를 거부한다. BYTES의 사이트 인코딩은 아직 확인되지 않아 화면은 UTF-8 참고 바이트 수만 표시한다. 제한/공백 기준 UNKNOWN은 사용자가 실제 사이트에서 확인한다. 별도의 사이트 기준 확인은 요구하지 않는다.

fork 본문은 `{requestId}`다. 같은 지원의 CONFIRMED 원본에서 고정 공고·입력·문항·답변을 복사한 DRAFT(revision 0, `confirmedAt` null, `parentLetterId`=원본)를 만든다. 현재 준비/문항으로 바꾸지 않는다. 새 생성은 PREPARING만 허용한다. `(application_id, request_id)` 기존 유일키를 재사용하고, 같은 키/같은 부모 재시도는 현재 파생본을 반환한다. 다른 부모나 일반 생성과 키가 충돌하면 409 `REQUEST_CONFLICT`다. 원본이 DRAFT면 409 `LETTER_NOT_CONFIRMED`다.

복사는 확정본의 저장된 답변만 대상으로 한다. 문항별 복사와 전체 복사를 제공하며, 전체 텍스트는 순서대로 `문항 문구\n답변`이고 문항 사이는 빈 줄이다. 클립보드는 클릭 시에만 쓰고 성공 후에 완료를 표시한다. 실패하면 읽기 전용 텍스트를 선택해 직접 복사할 수 있게 한다. 작성 중 답변과 미저장 값은 복사 대상에서 제외한다. 확정본 수정은 fork로 새 초안을 만든다.

제출본 POST는 `documentVersionId`/`fileId`/`letterVersionId` 중 정확히 하나를 받는다. `letterVersionId`는 `kind=COVER_LETTER`이며 같은 소유자/지원의 CONFIRMED 버전만 허용한다. 기존 SUBMITTED 조건·역할별 1개·요청 키/지문·재시도·기존 참조 교체 거부는 유지한다. 응답 `SubmittedDocumentView`에 `letterVersionId`를 추가한다. 확정본이면 `documentId`/`documentVersionId`/`versionNo`/`documentTitle`/`file`은 모두 null이고 `letterVersionId`는 UUID다. 파일형은 기존 필드를 유지하고 `letterVersionId`는 null이다. GET 목록은 두 형식을 모두 반환한다. 제출 확인 이후 확정본을 명시적으로 선택하고 실제 사용 확인을 체크한 경우에만 연결한다. 제출본 보관은 지원 상태와 당시 공고를 유지한다. 제출본 documents 백엔드는 이 출처 확장을 반영했고, 화면/BFF도 연결하고 실제 PG/보안 필터 결합 검증을 통과했다. 실제 브라우저 조작은 미검증이다.

## F01/F02 지원 목록 정렬·필터 (2026-12-21)

상세 규칙은 [지원 목록 계약](application-list-contract.md)을 따른다. 기존 V1~V11을 재사용하며 새 테이블·컬럼·의존성은 없다. 목록 응답은 기존 요약만 유지하고 본문을 추가하지 않는다. 백엔드와 프론트를 구현·통합하고 실행 검증했다. 상세 결과는 인수인계를 따른다. 검증 범위는 인수인계에 구분한다.

`GET /api/applications`는 기존 `page`/`size`에 `submissionStatus` ALL|PREPARING|SUBMITTED, `sort` NEWEST|DEADLINE, `deadline` ALL|TODAY|SOON|CLOSED|OPEN|UNKNOWN을 추가한다. 생략 시 API 기본값은 ALL/NEWEST/ALL이다. 기존 `PREPARING`/`SUBMITTED` 호출도 유지한다. 각 쿼리는 한 번만 허용하고, 빈 값·잘못된 값·알 수 없는 키·중복 키는 400이다. BFF와 백엔드가 모두 검증하며 사용자 입력을 SQL 문자열에 결합하지 않는다.

시각은 서버 Clock에서 요청마다 한 번 캡처하고 Asia/Seoul로 계산한다. DATE는 해당 날짜 전체를 유효하게 보고 다음 날 00:00부터 마감됨이다. DATE_TIME은 `closesAt` instant에 도달하면 마감됨이며 다른 offset도 같은 순간으로 처리한다. TODAY는 아직 마감되지 않은 한국 날짜 오늘의 DATE/DATE_TIME, SOON은 아직 마감되지 않은 한국 날짜 D-1~D-3, CLOSED는 날짜/시각이 지난 DATE/DATE_TIME, OPEN과 UNKNOWN은 각각 kind가 같은 행이다. 상태 필터와 마감 필터는 AND다. 필터·정렬·페이지·총개수는 DB에서 계산한다.

DEADLINE 순서는 아직 유효한 날짜/시각 마감, 상시 OPEN, 미확인 UNKNOWN, 이미 마감된 날짜/시각이다. 유효한 마감은 실제 종료 기준 오름차순이며 DATE의 정렬 기준은 다음 날 00:00 한국 시각이다. 이미 마감된 그룹은 최근 마감 우선이다. 동률은 `createdAt` DESC/`id` ASC다. 마감 경과만으로 PREPARING/SUBMITTED를 바꾸지 않는다. `/applications` 기본 화면은 PREPARING/DEADLINE/ALL/page=0이며, 조건은 URL에 보존한다.

## F02 지원 내용 수정·휴지통·복구 (2026-12-21)

상세 입력·재시도·충돌·화면 규칙은 [지원 내용 수정·휴지통·복구 계약](application-management-contract.md)을 따른다. 기존 V1~V11의 `job_application.revision`/`trashed_at`을 재사용하며 새 테이블·컬럼·의존성은 없다. 로그인 소유자와 Origin/CSRF 규칙을 유지한다. 수정 PUT 요청·지원 응답은1MiB, 기존 생성 POST 요청은256KiB 제한이다. 백엔드·프론트를 구현·통합하고 실행 검증했다. 상세 결과는 인수인계를 따른다. 실제 로그인 브라우저 조작도 별도 미검증 범위다.

현재 공고·메모만 바꾸고 제출 상태·제출일·제출 당시 공고, 준비 revision, 문서/문항/초안/확정본/제출본 참조는 유지한다. 저장된 정규화 내용과 같으면 오래된 revision이어도 현재 view를 변경 없이 반환한다. 실제 변경은 정확한 revision이 필요하고 지원 revision과 `updatedAt`만 갱신한다. 휴지통 이동은 행을 지우지 않고 `trashedAt`/`updatedAt`/revision만 갱신한다. 이미 휴지통이면 유효한 오래된 revision에도 204이며 시각/revision은 그대로다. 복구는 `trashedAt`을 비우고 정상 목록에 다시 나타나게 할 뿐 지원 상태를 바꾸지 않는다. 이미 활성이면 유효한 오래된 revision에도 현재 view를 변경 없이 반환한다.

휴지통 목록은 로그인 소유자의 `trashedAt != null`만 DB에서 요약·총개수·페이지를 계산하고 `trashedAt` DESC/`id` ASC로 정렬한다. 요약은 `{id,companyName,postingTitle,submissionStatus,submittedOn,revision,trashedAt}`이며 긴 본문은 제외한다. 일반 목록 계약은 바꾸지 않는다. 정상 목록/상세/수정/제출·준비·초안·제출본 조회·쓰기에서 휴지통은 404다. 공통 파일/기본 문서 라이브러리는 별도 자원으로 유지한다. 잘못된 수정/복구 입력과 DELETE 쿼리는 400 `INVALID_APPLICATION`, 충돌은 409 `REVISION_CONFLICT`다. 영구 삭제·자동 비우기·제출일/상태 정정은 이번 범위 밖이다.

## F02 전형 단계·결과 직접 기록 (2026-12-21)

상세 입력·재시도·충돌·화면 규칙은 [전형 단계·결과 직접 기록 계약](application-progress-contract.md)을 따른다. V12는 기존 `job_application`에 전체 상태 컬럼을 추가하고 `application_stage`를 새로 둔다. 기존 V11 지원·서류·초안 데이터는 유지한다. 로그인 소유자와 Origin/CSRF 규칙을 유지하며, 요청/응답 JSON은 1MiB다. 새 의존성은 없다. 백엔드·프론트를 구현·통합하고 실행 검증했다. 상세 결과는 인수인계를 따른다. 실제 Google·로그인 브라우저·Gmail·AI 연동은 별도 미검증 범위다.

제출 상태, 개별 전형 결과, 전체 최종 상태는 각각 독립이다. 전형 결과는 `UNKNOWN`/`PASSED`/`FAILED`, 전체 상태는 `IN_PROGRESS`/`FINAL_PASSED`/`FINAL_FAILED`/`WITHDRAWN`이다. 서류 합격이 최종 합격을 뜻하지 않으며, 시간 경과·전형 숨김·다른 전형 결과로 전체 상태를 자동 변경하지 않는다. 최종 결과에서 `IN_PROGRESS`로 명시적 정정할 수 있고, 전형 결과도 양방향 수정할 수 있다. 최초 `IN_PROGRESS`는 최종 결과 미기록의 기본 관리값이며 기존 지원의 실제 결과를 추정해 채우지 않는다.

`GET`은 준비 중 지원도 가능하다. 실제 새 등록·수정·숨김·전체 상태 변경은 `SUBMITTED`에서만 허용하며, 준비 중이면 409 `APPLICATION_NOT_SUBMITTED`다. 이미 처리한 무해한 재시도는 현재 상태와 오래된 revision보다 먼저 판정한다. 같은 전체 상태 PUT, 같은 정규화 내용의 전형 PUT, 이미 숨긴 전형 DELETE는 유효한 stale revision에도 변경 없이 반환한다. 같은 등록 키·같은 최초 정규화 입력의 POST는 현재 `StageView`를 반환하며, 나중에 수정·숨긴 경우에도 현재 결과이고 다시 살리지 않는다. 같은 키에 다른 최초 입력은 409 `REQUEST_CONFLICT`다.

같은 단계 종류는 반복할 수 있고, 각 전형은 독립 UUID와 자체 revision을 가진다. 전체 상태 변경은 `overall_revision`만, 전형 수정·숨김은 해당 전형 revision만 올린다. 지원 제출 revision·준비 revision·당시 공고·서류·초안·확정본은 바꾸지 않는다. 등록은 숨김 포함 최대 `position`+1로 끝에 추가하며, `position`과 최초 요청 지문은 수정 후에도 유지한다. 목록은 활성 전형만 DB에서 개수·페이지를 계산한다. 제거는 물리 삭제가 아니라 `hidden_at` 숨김이다.

`ProgressView`는 `{applicationId,companyName,postingTitle,submissionStatus,overallStatus,revision,updatedAt}`이며 `revision`은 `overall_revision`, `updatedAt`은 null 또는 전체 상태 변경 시각이다. `StageView`는 `{id,applicationId,kind,title,result,position,revision,hiddenAt,createdAt,updatedAt}`다. 잘못된 값·누락·음수 revision은 400 `INVALID_PROGRESS` 또는 `INVALID_STAGE`, 타인/휴지통 지원은 404 `APPLICATION_NOT_FOUND`, 타인/다른 지원/없는/숨긴 수정 대상은 404 `STAGE_NOT_FOUND`다. 충돌은 409 `REVISION_CONFLICT`/`REQUEST_CONFLICT`/`APPLICATION_NOT_SUBMITTED`다. 화면 경로는 `/applications/{id}/progress`이며 준비 중은 조회와 지원 완료 기록 안내만 제공한다. 메일/AI 자동 추정, 전형 순서 재배치/복원 UI는 후속이다. 일정·할 일은 아래 절과 [일정·할 일 직접 관리 계약](schedules-tasks-contract.md)을 따른다.
- 전형 조회·저장 응답의 회사명과 공고 제목은 제출 당시 정보를 우선한다. 준비 중이거나 제출 당시 기록이 없는 지원에는 현재 값을 쓴다. 두 필드는 읽기 전용이며 메일 연결 요청은 지원 ID와 메일 ID만 사용한다.

## F02 일정·할 일 직접 관리 (2026-12-21)

상세 입력·재시도·충돌·화면 규칙은 [일정·할 일 직접 관리 계약](schedules-tasks-contract.md)을 따른다. V13은 개념 `SCHEDULE`/`REVIEW_TASK`를 `application_schedule`/`review_task`로 두는 계약이다. 기존 V1~V12는 수정하지 않는다. 기존 지원·전형을 재사용하고, 일정 `stageId`는 null 또는 같은 지원·소유자의 활성 전형이다. 로그인 소유자와 Origin/CSRF 규칙을 유지하며, 요청/응답 JSON은 1MiB다. 새 의존성·버전·환경은 없다. 현재 계약·V13 스키마·다가오는 일정 5개·지원별 `/applications/{id}/planning` 화면을 구현·통합하고 실행 검증했다. 상세 검증 결과는 인수인계를 따른다. 실제 로그인 브라우저 조작은 미검증이다. 실제 Google·로그인 브라우저·Gmail·AI 연동은 별도 미검증 범위다.

일정과 할 일은 각각 독립 식별·수명·revision·완료 조건을 가지므로 지원/전형의 단일 컬럼이나 JSON으로 합치지 않는다. 일정은 같은 지원의 선택적 전형에 여러 건, 할 일은 지원에 여러 건 연결한다. 할 일은 전형 FK가 없다. 조회는 준비 중·지원 완료 모두 허용한다. 할 일의 생성·수정·숨김도 준비 중·지원 완료 모두 허용한다. 일정의 생성·수정·숨김은 `SUBMITTED`에서만 허용하며, 준비 중이면 409 `APPLICATION_NOT_SUBMITTED`다. 전체 최종 상태로 차단하지 않는다. 일정 상태는 `PLANNED`/`COMPLETED`/`CANCELLED`, 할 일 상태는 `OPEN`/`COMPLETED`다. 일정 완료/취소·시간 경과·링크 열기는 전형/전체/제출 상태를 바꾸지 않는다. 사용자가 직접 다시 `PLANNED`/`OPEN`으로 바꿀 수 있다.

일정 `startsAt`은 필수 ISO offset datetime이며 유효 연도는 0001~9999, 나노초는 마이크로초로 절삭한다. `timeZone`은 첫 버전 `Asia/Seoul`만 허용한다. 저장은 `TIMESTAMPTZ`이고 화면 입력·표시는 한국 시간(UTC+09:00)임을 명시한다. 과거 일정도 입력할 수 있고 시간 경과로 자동 완료하지 않는다. 종료 시각·종일 일정은 이번 범위가 아니다. 연결된 전형이 숨겨져도 일정은 유지·조회하며 `stageHidden=true`로 표시한다. 수정에서 동일 `stageId` 유지·연결 해제는 가능하고, 새 연결/변경 대상만 활성 검사한다. 숨긴 전형의 일정도 upcoming에서 빠뜨리지 않는다.

모든 변경은 부모 지원 `revision`/`updated_at`, `preparation_revision`, `overall_revision`/`updated_at`, 전형 revision, 제출 공고·서류·확정본을 바꾸지 않는다. 각 자식 revision만 사용한다. 숨김은 `hidden_at`/`updated_at`/`revision`만 바꾸고, 휴지통은 행을 보존하며 일반 API는 404다. 복구하면 같은 ID로 조회한다. 완료 시각 `completedAt`은 서버 Clock의 마이크로초 now다. 새 `COMPLETED` 입력 또는 미완료→완료 때만 설정하고, 계속 `COMPLETED` 편집은 기존 시각을 유지하며, `PLANNED`/`CANCELLED`/`OPEN`으로 바꾸면 null이다. 생성 초기 상태도 사용자가 고를 수 있다.

제목은 Java.strip 후 1~200 UTF-16자, 메모는 Java.strip/null→빈 문자열 최대 4000자다. 일정 `location`/`joinUrl`/`materials`와 할 일 `linkUrl`은 각각 최대 2000자다. URL은 빈 문자열 또는 절대 http/https이며 host가 필요하고 userInfo는 금지한다. 서버는 URL에 접속하지 않으며 화면은 링크 텍스트와 새 창 `noopener`/`noreferrer`만 사용한다. `location`/`materials`/`notes`는 일반 텍스트로 렌더링한다. `joinUrl`/`linkUrl`은 선택 필드로 null을 빈 문자열로 정규화한다.

각 목록은 `Page={items,page,size,totalElements,totalPages}`, page 0~2147483647/size 1~100, 기본 0/20이다. ASCII 숫자만 허용하고 중복/빈/미지/범위 초과 쿼리는 400이다. 숨김은 DB count/page에서 제외한다. UUID는 엄격 검사한다. DELETE는 revision 하나만 ASCII 0~Long.MAX_VALUE이고 CSRF는 헤더다.

각 POST는 `requestId` UUID와 최초 정규화 입력 fingerprint를 불변 보관하고 `UNIQUE(application_id,request_id)`다. 같은 키/최초 입력이면 현재 자식을 반환하며 편집/숨김 후에도 부활하지 않는다. 다른 최초 입력은 409 `REQUEST_CONFLICT`다. 이 재시도 검사는 현재 `SUBMITTED`/활성 전형 검사보다 먼저이며, 부모 소유/활성 검사는 항상 먼저다. PUT은 숨김 404, 정규화 내용이 같으면 유효한 stale revision에도 그대로 반환하고, 실제 변경은 정확한 해당 자식 revision에서 +1이다. DELETE 이미 숨김은 stale revision에도 204, 실제 변경은 정확한 revision에서 +1이다. revision 오버플로는 409 `REVISION_CONFLICT`로 원자적 거부한다. 제목/URL/날짜/enum/필수값 누락은 400 `INVALID_SCHEDULE`/`INVALID_TASK`다. 미존재 자식은 404 `SCHEDULE_NOT_FOUND`/`TASK_NOT_FOUND`, 잘못된 새 전형 참조는 404 `STAGE_NOT_FOUND`다.

`ScheduleView={id,applicationId,stageId,stageTitle,stageHidden,title,startsAt,timeZone,location,joinUrl,materials,notes,status,completedAt,revision,hiddenAt,createdAt,updatedAt}`. `stageId`가 null이면 `stageTitle=null`/`stageHidden=false`다. 모든 nullable key도 반드시 포함한다. 시각은 ISO offset 문자열이다. `GET /api/schedules/upcoming?size=5`는 `{items:[UpcomingScheduleView],asOf}`를 반환한다. size는 1~20 ASCII 숫자만 유일 키, 기본 5다. 서버 Clock을 1회 캡처한 기준으로 `starts_at>=asOf` AND `status=PLANNED` AND `hidden_at IS NULL` AND 부모 활성 AND 소유자다. `starts_at` ASC/`id` ASC LIMIT SQL이며 count는 없다. `UpcomingScheduleView`는 `ScheduleView` 필드에 `companyName`/`jobTitle`을 추가한다. `asOf`는 ISO offset이다. 응답 유실/부분 실패를 0건으로 대체하지 않는다.

`TaskView={id,applicationId,title,linkUrl,notes,status,completedAt,revision,hiddenAt,createdAt,updatedAt}`. nullable key를 포함한다.

화면은 지원 상세에서 `/applications/{id}/planning`으로 진입한다. 일정과 할 일 각각 등록/목록/편집/완료/숨김을 제공하고, 일정은 준비 중 읽기 전용 안내, 할 일은 허용한다. 페이지 URL `schedulePage`/`taskPage`는 각각 엄격 파싱한다. 기존 stage page API로 전형 선택 목록을 끝까지 페이지 조회하며 하드코딩 100개 절단을 하지 않는다. 연결된 숨김 전형은 기존 연결로 표시/유지할 수 있다. 저장 실패/409는 입력/revision을 유지하고, 명시적 최신 조회는 미저장 입력 폐기 확인·조회 실패 시 보존한다. 다른 영역 저장이 미저장 입력을 덮지 않는다. 미해결 등록 `requestId`+입력은 같은 지원의 재조회/페이지 이동에도 유지하고, 수정/확정된 명령/지원 변경 시에만 교체한다. abort/세대와 pending 초기화로 늦은 응답/페이지 전환을 처리한다. 목록/상세의 공고·제출 서류 링크를 유지한다. 지원 목록 상단에는 다가오는 일정 5개, 회사/전형/일시/상세 링크와 실패/로그인/빈 목록 구분을 둔다. 기존 필터/목록 실패와 별도 상태다. 메일·알림·달력·반복 일정·영구 삭제는 후속이다.

## F07/F08 로컬 문서 텍스트 추출 (2026-12-21)

상세 입력·재시도·워커·파서·화면 규칙은 [로컬 문서 추출 구현 계약](local-document-extraction-contract.md)을 따른다. 설계 배경은 [통합 설계](content-extraction-plan.md)에 둔다. 이번 범위는 `DOCUMENT_TEXT`만이다. 사용자는 PDFBox 3.0.8·POI 6.0.1 도입과 이번 구현을 이미 승인했다. 백엔드 API·파서·V14 코드는 있으며, 백엔드279건/bootJar, 프론트168건/lint/typecheck/build, HTTP282조건과 health/HTML을 통과했다. 실제 파서와 PG/파일 결합 검증 및 독립 V13→V14 보존/제약을 확인했다. 이전 기능의 백엔드250건·프론트153건·HTTP249조건을 추출 기능 통과로 재사용하지 않는다.

소유한 정확한 `documentVersionId`의 READY PDF/DOCX만 받는다. 숨긴 기본 문서·제출 전용 문서의 과거 버전도 허용한다. 단독 `fileId`는 입력으로 받지 않는다. 조회·등록은 로그인 소유자만 가능하고, 쓰기는 기존 CSRF/Origin을 따른다. 새 경로 요청/응답 JSON은 1MiB다. 목록은 `page` 0~2147483647/`size` 1~100, 미리보기는 `size` 1~50이며 ASCII 숫자만 허용한다. 빈/중복/미지 쿼리와 개별 GET/POST의 쿼리는 400이다. UUID는 엄격 검사한다.

| 요청 | 성공 | 주요 실패 |
|---|---|---|
| `POST /api/document-versions/{versionId}/extractions` `{requestId,retryOf?}` | 새 작업 202, 같은 최초 입력 재전송 200 `ExtractionView` | 400 `INVALID_EXTRACTION`, 404 `DOCUMENT_VERSION_NOT_FOUND`/`EXTRACTION_NOT_FOUND`, 409 `REQUEST_CONFLICT`/`EXTRACTION_IN_PROGRESS`/`INVALID_RETRY`, 429 `EXTRACTION_RATE_LIMITED`, 503 `EXTRACTION_UNAVAILABLE` |
| `GET` 같은 collection `?page=0&size=20` | 200 본문 제외 페이지 | 잘못된 쿼리400, 타인/없는 버전404 |
| `GET /api/extractions/{id}` | 200 `ExtractionView` | 타인/없는 작업404 `EXTRACTION_NOT_FOUND` |
| `GET /api/extractions/{id}/preview?page=0&size=20` | 200 `ExtractionPreview` | 성공 전409 `EXTRACTION_NOT_READY` |
| `POST /api/extractions/{id}/review` `{revision,reviewed:true}` | 200 `ExtractionView` | 성공 전409 `EXTRACTION_NOT_SUCCEEDED`, 충돌409 `REVISION_CONFLICT` |

같은 소유자/`DOCUMENT_TEXT`/`requestId`의 최초 입력 재전송은 엔진 가용성보다 먼저 현재 작업을 반환한다. 지문은 문서 버전 ID와 `retryOf`(없으면 null)다. 같은 키에 다른 최초 입력은 409다. 실패 재시도는 같은 POST에 새 `requestId`와 `retryOf`를 지정한 새 행이며, 이전 실패/성공 결과를 덮지 않는다. 같은 버전의 미종료 작업은 1개, 소유자별 미종료는 최대 3개다. 새 실행이 꺼져 있으면 새 예약만 503이고 행은 만들지 않는다.

`ExtractionView`는 `{id,kind:"DOCUMENT_TEXT",documentId,documentVersionId,versionNo,file,status,engine,pipelineVersion:"doc-text-v1",failureCode,retryOf,charCount,pageCount,completeness,warnings,reviewed,revision,reviewedAt,createdAt,startedAt,finishedAt}`다. 성공 전 `charCount`/`pageCount`/`completeness`는 null, `warnings`는 `[]`다. 성공 `completeness`는 `UNVERIFIED`만 두고, 경고에는 `LAYOUT_UNVERIFIED`/`OCR_NOT_PERFORMED`를 항상 포함한다. DOCX 성공의 `pageCount`는 null이다. 파서 실패는 작업 `FAILED`와 안전한 코드로 남기고 상태 조회는 200이다. 보호·무텍스트·손상·한도 초과를 전체 성공으로 표시하지 않는다. 검토는 성공 작업의 명시적 `reviewed=true`만 받으며, 같은 완료 재전송은 stale revision에도 변경 없이 반환한다. 검토 metadata revision은 작업 결과와 독립이다. 추출·검토는 부모 문서·초안/확정본·원본 파일·지원/준비 revision을 바꾸지 않는다.

미리보기는 저장된 원문을 서버에서 2000 UTF-16자 단위로 나눈 페이지이며, 원본 PDF 쪽수와 다르다. 원문을 잘라 저장하지 않는다. 계약상 화면은 `/document-versions/{versionId}/extractions`에서 목록·등록·원본 파일 보기를, `/extractions/{id}`에서 상태·폴링·미리보기·경고·사용자 검토·실패 재시도를 제공한다. `/documents`의 현재/버전, 준비 선택의 정확한 버전, 초안 입력, 파일형 제출본에서 진입 링크를 둔다. 캡처와 letter형 제출본처럼 버전이 없으면 링크를 두지 않는다. 새 `GET /api/document-versions/{versionId}`는 추가하지 않는다. 원문 텍스트는 일반 텍스트로만 그리고, 완료가 AI/문항 반영을 뜻하지 않는다고 안내한다. 화면·BFF 통합과 실행 검증을 완료했다. 캡처 OCR·AI·Gmail은 후속이다.
## 공고 붙여넣기 보완 안내

2026-12-27 F06: 사람인 API 신청 승인 대기로 `/applications/new`에 로컬 본문 붙여넣기→후보 확인→선택 반영을 추가했다. 별도 서버 API·DB·외부 전송은 없으며 기존 지원 저장 계약을 재사용한다. [붙여넣기 계약](pasted-posting-contract.md)과 [검증](pasted-posting-validation.md)을 따른다. 기존 사람인 공식 조회 경로는 유지한다.

## 모의 메일함

로그인 사용자별 메모리에서만 동작한다. 실제 OAuth 권한이나 메일 내용, 지원 ID를 받지 않는다. 변경 요청은 기존 Origin·CSRF 검사를 거치며 요청 본문을 보내지 않는다.

- GET `/api/mail-demo`는 connected, lastSuccessAt(UTC 또는 null), failed, messages를 반환한다. 각 메시지는 id, subject, result, status로 구성한다.
- POST `/api/mail-demo/{connect|sync|fail|disconnect}`는 연결과 최초 확인, 수동 재확인, 실패 재현, 해제를 처리하고 같은 형식의 상태를 반환한다.
- POST `/api/mail-demo/messages/{id}/{review|ignore}`는 검토 대기 상태를 검토 완료 또는 무시로 변경한다. 같은 처리는 재시도 가능하며 반대 결정은 409, 대상 없음은 404다.
- 전형 저장은 별도 전형 API를 사용한다. 예시 메시지의 결과는 고정값이며 실메일 판별 품질 검증에 사용할 수 없다.

## Gmail 채용 메일 수동 확인

실제 Gmail은 모의 메일함과 독립적으로 동작한다. [별도 연결](authentication.md)이 유효한 동안 로그인 사용자 본인만 조회할 수 있다. 동의만으로 메일을 조회하지 않는다.

- GET `/api/gmail/inbox`는 서버 메모리에 있는 목록만 반환한다.
- POST `/api/gmail/company/{applicationId}`는 로그인·CSRF·Gmail 연결이 필요하다. 프론트는 본문과 쿼리를 받지 않는다. 본인의 지원 완료 건에서 회사명을 읽어 Gmail에 따옴표로 감싼 구문으로 전달한다. 문자·숫자가 하나 이상 있어야 하며 100자까지 공백, ㈜, 괄호, 마침표, 쉼표, &, 하이픈을 허용한다.
- 보낸편지·임시보관을 제외한 최근 30일의 첫 5건을 임시 목록에 합친다. 응답 `{inbox, ids, more}`에서 ids는 목록에 남은 미연결 또는 현재 지원 연결 메일 중 무시하지 않은 ID이고 more는 Gmail의 추가 결과 여부다. 기존 연결과 무시 결정을 유지한다. 일반 확인의 페이지·마지막 성공 시각·실패 여부·자동 확인 주기는 갱신하지 않는다. 지원 없음은 404, 미제출·연결 만료·조회 중 충돌은 409, 검색 불가능한 회사명은 422, 외부 검색 실패는 502다.
- POST `/api/gmail/sync`는 첫 조회 시 최근 30일, 이후 완료한 조회 시점부터 [Gmail 검색 조건](https://developers.google.com/workspace/gmail/api/guides/filtering)을 사용한다. 보낸편지·임시보관함을 제외하고 채용, 서류전형, 면접, 합격, 불합격, 전형결과, 코딩테스트 중 하나를 포함한 메일을 페이지당 최대 5건 확인한다. 키워드 검색이라 누락과 무관한 결과가 있을 수 있다.
- 메일 ID로 중복을 제거한다. 제목과 미리보기로만 결과를 추정하고 본문 전체와 첨부파일은 요청하지 않는다. 미리보기와 페이지 토큰은 화면에 반환하지 않는다. 연결별 최대 100건의 제목·판별·연결 상태를 보관하며 이전 항목이 밀려날 수 있다. 만료·해제 시 즉시 접근을 차단하며 서버 메모리는 주기적으로 정리한다.
- POST `/api/gmail/messages/{id}/unlink/{applicationId}`는 로그인·CSRF·활성 Gmail 연결을 요구한다. 프론트는 본문과 쿼리를 받지 않는다. 현재 연결된 본인 지원 완료 건의 ID로 해제하면 미연결 상태의 메일을 포함한 검토 목록을 반환한다. 미연결 상태에서 재요청은 성공한다. 다른 지원에 연결됐거나 제외한 메일은 409, 찾을 수 없는 메일·지원은 404다. Gmail 원본, 전형 결과와 자동 확인 설정은 변경하지 않는다.
- POST `/api/gmail/messages/{id}/link/{applicationId}`로 본인의 지원 완료 건에 연결하거나 POST `/api/gmail/messages/{id}/ignore`로 검토 목록에서 제외한다. 같은 결정은 재시도할 수 있고 상충하는 결정은 409로 거절한다. 전형 결과는 사용자가 입력한 뒤 저장할 때만 바뀐다.
- 응답은 lastSuccessAt, failed, hasMore, messages를 담는다. 메일별 필드는 id, subject, result, applicationId, ignored다. 최종 페이지까지 처리해야 성공 시각이 갱신된다. 조회 실패 시 failed=true로 기존 목록과 진행 위치를 유지한다. 원격 조회 중 연결이 바뀌면 응답을 폐기한다.

## Gmail 자동 확인

Gmail 연결과 별도로 사용자가 자동 확인을 켜야 한다. 한 번 켜면 화면을 닫아도 서버에서 실행된다. 로그아웃은 연결 해제와 다르다. 중단하려면 자동 확인을 끄거나 연결을 해제한다.

- GET `/api/gmail/auto`로 현재 상태를 조회한다. POST `/api/gmail/auto/enable`과 POST `/api/gmail/auto/disable`은 본문 없이 로그인·Origin·CSRF 검사 후 설정을 변경한다. 활성 연결 없이 켜면 409다.
- 응답은 enabled, running, nextCheckAt(UTC 시각 또는 null), failures(연속 실패 횟수)다. 화면의 시각은 한국 시간으로 표시한다.
- 서버가 5초 간격으로 실행 대상을 찾는다. 첫 확인은 활성화 후 다음 실행부터 진행한다. 수동 확인과 동일한 검색·중복 제거·페이지 위치를 사용하고 동시 조회를 막는다. 다음 페이지가 남으면 5초 뒤, 마지막 페이지까지 성공하면 10분 뒤부터 다시 확인한다. 실패하면 1·2·4·8·10분까지 간격을 늘린다.
- 자동 확인을 끄면 진행 중이던 자동 조회의 응답을 버린다. 수동 확인과 저장한 전형 기록은 유지된다. 임시 연결 만료·해제·교체 또는 서버 재시작 후에는 설정을 이어받지 않는다.
- 한국어 합격·불합격 명시 문구만 결과 후보로 제시한다. 정정, 인용, 조건, 모순된 결과는 미확인으로 두며 실제 전형은 직접 저장해야 변경된다.

## Gmail 연결 만료와 권한 거절

- GET `/api/gmail/status`와 POST `/api/gmail/disconnect` 응답은 enabled, connected, expiresAt 세 필드다. 연결 중에는 expiresAt이 UTC 시각이고, 연결이 없으면 null이다. 토큰은 반환하지 않는다.
- Gmail 조회 중 Google이 HTTP 401을 반환하면 해당 요청에 사용한 권한과 임시 목록만 제거한다. 뒤늦은 거절 응답이 새로 연결한 계정의 권한이나 자동 확인 설정을 지우지 않는다. 403·429·서버 오류는 권한을 삭제하지 않고 기존 실패 처리 정책을 따른다.
- 목록 요청에서 409를 받으면 연결 상태를 다시 확인한다. 동시 요청 충돌도 409일 수 있으므로 상태 응답으로 연결 종료를 확인한 경우에만 재연결을 안내한다. 권한 만료로 자동 확인이 종료된 뒤에는 사용자가 직접 다시 연결하고 자동 확인을 켠다.
