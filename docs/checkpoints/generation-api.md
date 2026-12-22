# Checkpoint: generation-api

- Updated (UTC): 2026-12-22T11:50:00Z
- Work item: AI 자기소개서 수정안 생성 큐·API·명시적 가져오기 (백엔드)
- Branch: 조회하지 않음 (git 미실행)
- Worktree: H:/apply-track-generation-api
- Existing commit before this checkpoint: 조회하지 않음

## Settled API / DDL

공급자 중립 첫 조각. 운영 제공자는 항상 미구성이다. 가짜 제공자는 테스트에서만 쓴다. 실제 SDK·외부 호출·키는 없다.

### HTTP

공통: 로그인 CurrentUser, 쓰기 CSRF/Origin, `Cache-Control: private, no-store`. 생성 JSON 1MiB. 목록 page 기본 0/size 20, size 1~100, ASCII 숫자, 빈/중복/미지 쿼리 400. 개별 GET/POST는 쿼리 없음. UUID 엄격.

- `POST /api/applications/{applicationId}/letter-generations`
  body `{requestId, applicationRevision, preparationRevision, inputs:[{kind, documentVersionId, extractionId, reviewRevision}], incompleteSourceAcknowledged, externalTransmissionConfirmed, policyVersion, retryOf, possibleDuplicateCostAcknowledged}`
  - `retryOf`는 UUID 또는 null. 동의 두 값은 true 필수, 아니면 400 `CONSENT_REQUIRED`. 그 외 형식 오류 400 `INVALID_LETTER`.
  - `policyVersion`은 `letter-generation-v1`만 허용.
  - 소유/휴지통 확인 뒤 `(owner_id, request_id)` 동일 지문 재전송은 제공자 가용성·현재 제출 상태보다 먼저 저장된 작업 200. 다른 입력이면 409 `REQUEST_CONFLICT`.
  - 새 행은 제공자 구성 시에만 202. 미구성 503 `LETTER_GENERATION_UNAVAILABLE`/행 없음.
  - PREPARING, 정확한 `job_application.revision`=`applicationRevision`, `preparation_revision`=`preparationRevision`. 활성 문항 1~30 전부 확인. 현재 선택과 같은 RESUME+COVER_LETTER 두 입력. 각 DOCUMENT_TEXT는 같은 소유자·정확 버전·SUCCEEDED·reviewed=true·같은 reviewRevision.
  - 역할 부족 409 `SOURCE_REQUIRED`. 실패/빈 본문 409 `SOURCE_TEXT_MISSING`. revision 불일치 409 `REVISION_CONFLICT`. 지원 완료 409 `PREPARATION_CLOSED`. 문항 미확인 409 `QUESTIONS_NOT_CONFIRMED`.
  - 입력 합계(추출 본문+공고 5필드+문항 문구) 100000 UTF-16 초과는 행 없이 413 `INPUT_TOO_LARGE`.
  - 지원당 미종료(QUEUED/RUNNING/DISPATCHED) 1개 409 `GENERATION_IN_PROGRESS`. 소유자 미종료 1개 초과 429 `GENERATION_RATE_LIMITED`.
  - FAILED 재시도: 새 requestId + 같은 지원 FAILED `retryOf`. OUTCOME_UNKNOWN 재요청은 추가로 `possibleDuplicateCostAcknowledged=true`와 새 전송 동의. 그 외 409 `INVALID_RETRY`. 없는 추출/작업 404.
- `GET /api/applications/{applicationId}/letter-generations?page&size` → Page. 목록은 후보 답변 본문 제외.
- `GET /api/applications/{applicationId}/letter-generations/{jobId}` → 작업+성공 시 불변 후보. 휴지통/타인 404. 지원 완료는 이력 조회만.
- `POST /api/applications/{applicationId}/letter-generations/{jobId}/import` body `{requestId}`
  - 소유/휴지통 뒤 같은 가져오기 명령은 현재 제출 상태보다 먼저 기존 초안 200.
  - 새 가져오기는 PREPARING·SUCCEEDED·현재 두 부모 revision과 고정 스냅샷 일치. 불일치 409 `GENERATION_STALE`. 미성공 409 `GENERATION_NOT_SUCCEEDED`.
  - 작업당 초안 최대 1. 공급자 비활성에서도 가능. 외부 호출 없음.
  - 원자적으로 origin=AI / DRAFT / revision 0 편지+고정 입력+후보 답변. 기존 편지/지원/준비 revision 불변.

`LetterGenerationView={id,applicationId,status,applicationRevision,preparationRevision,policyVersion,incompleteSourceAcknowledged,externalTransmissionConfirmed,possibleDuplicateCostAcknowledged,retryOf,engine,pipelineVersion,failureCode,posting,inputs,questions,candidate,importedLetterId,createdAt,startedAt,dispatchedAt,finishedAt}`

`inputs[]={kind,documentId,documentVersionId,versionNo,documentTitle,extractionId,reviewRevision,file}`
`questions[]={questionId,position,prompt,limitValue,limitUnit,spacePolicy}`
`candidate={answers:[{questionId,position,prompt,limitValue,limitUnit,spacePolicy,text,usedSourceKinds}]}` 성공 전 null.
목록 항목은 candidate/posting 본문/questions 제외.

오류: 404 `APPLICATION_NOT_FOUND`/`EXTRACTION_NOT_FOUND`/`LETTER_GENERATION_NOT_FOUND`. 가져오기 응답은 기존 `LetterView`. `LetterView`/`LetterSummary`에 nullable `generationJobId`를 추가하고 origin은 `MANUAL|AI`.

### 작업 수명

상태 QUEUED→RUNNING(미전송)→DISPATCHED→SUCCEEDED/FAILED 또는 OUTCOME_UNKNOWN. 별도 PostgreSQL 큐. claimToken/세대/lease 120초 CAS. 외부 호출 90초, 호출 중 DB 잠금 없음. 미전송 claim만 최대 3회 회복. DISPATCHED 이후 만료·재시작·응답 유실은 자동 재호출 없이 OUTCOME_UNKNOWN. 전송 직전 소유/비휴지통/PREPARING 재검사, 부적합하면 전송 없이 FAILED.

출력: 문항 ID 집합·개수 정확, 서버 스냅샷 순 정렬. `LetterAnswerText` 최대 20000 UTF-16·LF/TAB 외 제어문자 거부. 알려진 CHARACTERS+공백 규칙 초과 실패. BYTES/UNKNOWN은 통과 판정하지 않음. `usedSourceKinds`는 요청 출처만. 부분 답변·절단 성공 없음. 성공은 후보만 저장하고 편지를 만들지 않음.

실패 코드: `OUTPUT_INVALID`/`OUTPUT_LIMIT_EXCEEDED`/`LIMIT_EXCEEDED`/`PROVIDER_ERROR`/`TIMEOUT`/`WORKER_INTERRUPTED`. 원문/프롬프트/키 로그 금지.

### V16

기존 V1~V15 불변. `content_extraction`에 정확 출처 유일키 추가. `letter_generation_job`/`letter_generation_input`/`letter_generation_question`/`letter_generation_answer`. 입력은 소유자·문서·정확 버전/파일·추출 ID 복합 FK와 검토 revision. 공고·문항 불변 스냅샷. `letter_version.origin`을 MANUAL|AI로 확장하고 `generation_job_id` 유일 출처. fork는 부모 origin을 보존하고 generation_job_id는 가져온 원본에만 둔다.

운영 `applytrack.letter-generation.polling-enabled` 기본 true. 테스트는 false 후 worker를 직접 호출. 운영 제공자 빈은 항상 unavailable.

## Progress

계약 고정. 구현 착수.

## Validation

미검증. 컴파일, 단위/PG, MockMvc, bootJar, git, Docker, 네트워크를 실행하지 않았다. 미검증 상태를 완료로 쓰지 않는다.

## Running commands / sessions

None

## Blockers

None

## Next action

V16·포트·큐·API·미구성 503·가짜 제공자 테스트 작성 후 루트 검증.

## Changed files

- docs/checkpoints/generation-api.md
- 목록 items는 metadata summary만: id,applicationId,status,applicationRevision,preparationRevision,policyVersion,providerName,modelName,retryOf,importedLetterId,failureCode,createdAt,startedAt,completedAt. posting/inputs/questions/candidate는 단건에만. detail8MiB 제한.
