# 첫 사용자 흐름 API 계약 초안

작성: 2026-12-19, 갱신: 2026-12-20. 대상은 F01/F06의 공고 정보 확인 → 준비 중 저장 → 목록·상세 재조회다. 공고 추출·후보 확인, 내부 계정 연결, 지원 등록·목록·상세 API와 화면·물리 스키마를 구현했다. 실제 Google 로그인과 사람인 조회는 외부 설정 후 검증한다. [서비스 흐름](service-flow.md)과 [데이터 모델](data-model.md)을 기준으로 구현 계약과 후속 검토안을 구분한다.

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
| `GET /api/applications` | 제출 상태·페이지·크기 | 200, 본인 지원 요약과 페이지 정보 | 잘못된 필터/페이지, 미인증 |
| `GET /api/applications/{id}` | 서버 발급 지원 ID | 200, 본인 지원 상세·수정 버전 | 미인증, 미존재/타인/휴지통 대상 |

ID는 클라이언트가 해석하지 않는 문자열로 다룬다. 지원·내부 소유자는 UUID이며 외부 로그인 식별자를 직접 소유자로 쓰지 않는다. 물리 PK/FK와 신뢰된 계정 매핑을 구현했고 목록·상세의 소유 범위와 휴지통 제외를 서버에서 검사한다.

목록의 `items`는 `id`, `companyName`, `postingTitle`, `deadline`, `submissionStatus`, nullable `submittedOn`, `revision`, `createdAt`, `updatedAt` 요약이다. `sourceUrl`, `jobDescription`, `qualifications`, `memo`, nullable `submittedPosting`은 상세 조회와 저장/제출 확인 응답에서 제공한다. 목록에 본문을 반복 전송해 프록시 응답 제한을 초과하지 않도록 분리했다. 현재 JPA 목록 쿼리는 전체 엔티티를 읽으며 DB projection 최적화는 후속이다.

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

- 현재 목록은 `page=0`, `size=20`, 최대100이며 생성 시각 내림차순·ID 오름차순의 안정적 순서다. 응답은 `{items,page,size,totalElements,totalPages}`다. 백엔드는 선택적 `submissionStatus=PREPARING|SUBMITTED`를 지원한다. 마감 가까운 순·상시/미확인/이미 마감의 우선순위와 필터 UI는 후속으로 남긴다.
- 미인증은 401, 입력 오류는 400, 미존재/타인/휴지통의 일반 상세 조회는 404를 제안한다. 조회 실패를 빈 목록이나 성공 응답으로 바꾸지 않는다.
- 오류 응답은 상태·안정적인 오류 코드·안내 문구·필드 오류를 공유하고 내부 예외·SQL·자격 증명을 노출하지 않는다. 구체적인 Problem Details 사용/추가 필드 형식은 공통 오류 계약에서 고정한다.
- 저장 응답 유실은 미저장을 뜻하지 않는다. UI는 연속 클릭을 막고 같은 입력의 재시도에 requestId를 유지한다. `(owner_id,request_id)`와 불변 fingerprint로 재시도를 판별한다. 동일 입력은 같은 지원 ID와 현재 상세를201로 반환하고 다른 입력은409 `REQUEST_CONFLICT`다. 변경 후 현재 값을 반환하며 과거 응답 전체를 복제한 저장소는 두지 않는다. 별도 URL 유일성은 없다. 키는 지원 행에 보존하고 자동 TTL은 없으며 영구 삭제 후 재전송 정책은 삭제 기능 구현 시 정한다.
- 추출 실패는 미지원/접근 실패/분석 실패와 부분 누락을 구분한다. 확인한 후보 값이 없는데 생성 성공으로 표현하지 않는다. 직접 입력으로 저장 흐름을 이어갈 수 있다.

## 5. 현재 검증 범위와 다음 항목

### 실제 제출 확인 계약 (F02, 2026-12-20)

`POST /api/applications/{id}/submission`은 로그인한 소유자가 실제 제출을 확인하는 명령이다. 채용 사이트에 서류를 전송하지 않으며 서류 보관 여부와 별개다. 본문은 `{ "submittedOn": "2026-12-20", "revision": 0 }`이다. 날짜와 현재 revision이 필수이며 미래 날짜(Asia/Seoul 기준)는 거부한다.

- 처음 확인은 현재 revision과 같아야 하며 제출 상태·지원일·당시 회사/모집명/주소/업무/요건을 같은 트랜잭션으로 고정한다. revision은1회 증가하고200 상세를 반환한다.
- 같은 지원·같은 제출일 재전송은 이전 revision이어도 현재 상세를 반환하고 시각/revision/제출 당시 정보를 다시 바꾸지 않는다. 다른 제출일은409 `SUBMISSION_CONFLICT`이며 별도 정정 기능 없이 덮어쓰지 않는다.
- 아직 준비 중인데 revision이 다르면409 `REVISION_CONFLICT`, 잘못된 입력/미래 날짜는400 `INVALID_SUBMISSION`, 타인/미존재/휴지통은404다. 미인증·CSRF 검사는 기존과 같다.
- 목록/상세에는 nullable `submittedOn`을 추가한다. 상세의 nullable `submittedPosting`은 당시 공고5개 필드이며 목록에는 본문을 추가하지 않는다. 과거 제출 상태에 원본 스냅샷이 없으면 현재 값으로 추정해 채우지 않는다.
- 실제 제출 서류의 파일 보관은 [파일·문서 계약](document-contract.md)으로 연결했다. AI 자기소개서 버전 연결·제출일 정정은 후속이다. 제출 확인 UI는 별도 날짜와 실제 제출 체크를 받고 서버 성공 응답 후에만 지원 완료로 표시한다.

1. Google OAuth 설정 후 실제 브라우저 로그인·취소·로그아웃을 검증한다. 테스트의 신뢰된 principal 주입은 Google 검증을 대신하지 않는다.
2. 사람인 키 설정 후 실제 공고 조회와 누락 안내를 검증한다. 공개 메타데이터 추출과 내 지원 저장은 별개다.
3. 실제 제출 확인은 아래 계약으로 구현했다. 일반 수정/휴지통·제출일 정정 API, 마감 정렬·필터는 후속이다. 제출 확인의 낙관적 잠금이 향후 수정 API 검증까지 대신하지 않는다.
4. PDF/DOCX 업로드·기본 문서 버전·지원별 실제 제출 파일 보관은 [별도 계약](document-contract.md)에 구현했다. 문항 캡처·AI 자기소개서·Gmail은 후속 연결한다. 고급 편집기·자동 제출은 기존 후속 목록을 유지한다.

파일 보관 확장 후 백엔드 전체108건과 bootJar, 프론트38건과 lint/typecheck/build를 통과했다. 실제 PostgreSQL·임시 비공개 파일 저장소·보안 필터/컨트롤러에서 원래 제출 파일의 교체/숨김 후 보존, 재시도·동시성·미인증·CSRF·타인404·실패 보상을 확인했다. 최신 런타임 HTTP 결과는 [인수인계](project-context.md)에 기록한다. 실제 Google·사람인·브라우저 조작 성공은 아직 검증하지 않았다.

## F07 문항 준비 확장 (2026-12-21)

`GET /api/applications/{id}/preparation`, `POST .../captures`, `DELETE .../captures/{captureId}?revision=N`, `PUT .../questions`를 연결했다. 상세 DTO/상한/준비 중·읽기 전용/재시도·소유권 규칙은 [문항 준비 계약](preparation-contract.md)을 기준으로 한다. 준비 JSON 요청/응답은1MiB이며 기존 다른 JSON 제한은 유지한다. 준비 편집은 지원 제출 revision·상태·당시 공고를 바꾸지 않는다. 기본 문서 등록/실제 제출 파일은 PDF/DOCX만, 캡처는 PNG/JPEG 구현 기본값을 사용한다. 실제 이미지 판독·AI 응답 생성 API는 아직 없다. 최신 검증 결과는 인수인계에 기록한다.
