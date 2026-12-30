# 자기소개서 확정·복사·제출본 연결 (F07/F08)

2026-12-30 변경. 답변 검토 한 항목만 확인한다. 답변 편집 시 검토가 해제된다. 화면은 문항별 사용량·남은 분량·초과량을 표시한다. 공백 기준 미확인은 공백 포함으로, 바이트는 UTF-8로 참고값을 표시한다. 합성 Chrome 23조건 통과. 아래 과거 검증 기록의 두 확인은 이전 동작이다.

2026-12-21. 기존 직접 작성 초안 계약의 확장이다. AI/문서 추출/자동 제출은 포함하지 않는다. 확정·복사는 지원 상태를 변경하지 않는다.

## 확정과 새 초안

2026-12-28 브라우저 검증 추가: `node scripts/check-letter-workflow-browser.mjs` Chrome19조건 PASS/FAIL0. 합성 API로 문항 확인→직접 초안→답변 중간 저장/복원→두 확인·편집 시 초기화·빈 답변/초과 차단→확정 읽기 전용→정확한 전체/문항 복사 및 복사 실패 대체 텍스트→확정본 복원을 연결했다. API 요청 본문/revision과 지원 PREPARING 유지도 확인했다. 실제 Google/DB 영속/OS 클립보드/채용 사이트 제출은 검증하지 않으며 기존 PG/API 검증과 구분한다.

기존 LetterView/LetterSummary의 status는 DRAFT|CONFIRMED, `confirmedAt`(DRAFT null, CONFIRMED timestamp), `parentLetterId`(기본 초안 null, 확정본에서 파생한 초안의 UUID)를 추가한다. 기존 입력 스냅샷은 보존한다.

- POST `/api/applications/{applicationId}/letters/{letterId}/confirmation` `{revision,answers:[{questionId,text}],reviewed:true}` →200 LetterView. 답변 정규화·전체 문항 ID·길이/제어문자 검사는 중간 저장과 동일. 모든 답변은 공백만으로 비어 있지 않아야 한다. 사용자 답변 검토 값은 true 필수. 지원 PREPARING·초안 DRAFT·정확한 revision에서 답변 전체 저장+CONFIRMED+confirmedAt+초안 revision1증가를 한 트랜잭션으로 처리한다. 기존 공고/문항/입력·지원 revision·준비 revision·지원 상태는 바꾸지 않는다.
- 이미 CONFIRMED이고 정규화 답변이 동일하면 오래된 revision/지원 SUBMITTED에도 기존 결과를 반환한다. 다른 답변이면409 LETTER_CONFIRMED. PUT answers는 같은 답변 재시도만 허용하고 확정본 변경은409 LETTER_CONFIRMED. 확정 실패는 답변까지 전부 롤백한다.
- POST `/{letterId}/fork` `{requestId}` →201 LetterView. 같은 지원의 CONFIRMED 원본에서 고정 공고/입력/문항/답변을 모두 복사한 DRAFT(revision0,confirmedAt null,parentLetterId=원본)를 만든다. 현재 준비/문항으로 바꾸지 않는다. 새 생성은 PREPARING만. `(application_id,request_id)` 기존 유일키 재사용, 같은 키/같은 부모 재시도는 현재 파생본 반환, 다른 부모/일반 생성과 키 충돌409 REQUEST_CONFLICT. 원본이 DRAFT면409 LETTER_NOT_CONFIRMED. 일반 초안 생성도 fork 요청 키와 혼동하지 않는다.
- 400 INVALID_LETTER(누락 확인/빈 답변 포함),409 ANSWER_LIMIT_EXCEEDED(아래 자동 계산에서 초과), LETTER_CONFIRMED, LETTER_NOT_CONFIRMED, 기존 REVISION_CONFLICT/PREPARATION_CLOSED. 소유자/지원 휴지통 확인은 기존과 같다. 잠금 순서는 지원→초안이다. 기존8MiB 제한/Origin/CSRF 유지.

## 글자수와 사이트 제한

이 앱의 문자 수는 Unicode code point 개수다. 공백 제외는 Unicode White_Space 집합(U+0009~000D,0020,0085,00A0,1680,2000~200A,2028,2029,202F,205F,3000)을 제거한다. CRLF는 저장 전 LF로 정규화한다. CHARACTERS이며 공백 기준 INCLUDED/EXCLUDED가 알려진 문항은 서버/화면에서 이 정의로 제한 초과를 검사한다. 중간 저장은 초과 허용, 확정은 초과 거부한다. 사용자에게 이 계산 기준을 명시한다.

BYTES의 사이트 인코딩은 아직 확인되지 않았다. 화면은 UTF-8 참고 바이트 수만 표시하고 사이트 통과로 판정하지 않으며 바이트 제한을 임의 인코딩으로 강제하지 않는다. 제한/공백 기준 UNKNOWN도 자동 통과라고 표시하지 않는다. 별도의 사이트 기준 확인은 요구하지 않는다. 빈 답변 판단도 위 공백 집합 사용. 실제 사이트 전송은 없다.

확정본만 문항별 답변 복사/전체 복사를 제공한다. 전체 텍스트는 순서대로 `문항 문구\n답변`, 문항 사이는 빈 줄이다. 클립보드는 클릭 시에만 쓰고 성공 후 완료를 표시한다. 실패 시 읽기 전용 텍스트를 선택해 직접 복사할 수 있게 한다. 작성 중 답변이나 미저장 값을 확정본처럼 복사하지 않는다. 확정본 수정은 fork로 새 초안을 만든다.

## 실제 제출본

기존 POST `/api/applications/{id}/submitted-documents`에 `letterVersionId?`를 추가한다. documentVersionId/fileId/letterVersionId 중 정확히 하나. letterVersionId는 kind=COVER_LETTER이며 같은 소유자/지원의 CONFIRMED 버전만. 기존 SUBMITTED 조건·역할별1개·요청 키/지문·재시도·기존 참조 교체 거부는 유지한다. 준비 중 초안을 보관했다고 실제 제출로 표시하지 않는다.

응답은 기존 SubmittedDocumentView에 `letterVersionId`(파일형 null)를 추가한다. 자기소개서 확정본이면 documentId/documentVersionId/versionNo/documentTitle/file은 모두 null, letterVersionId는 UUID다. 기존 파일형은 기존 필드를 유지한다. 프론트는 배타적인 두 형식만 허용한다. GET 목록은 두 형식 모두 반환하며 확정본 상세 링크를 제공한다. 제출 확인 이후 확정본을 명시적으로 선택하고 실제 사용 확인을 체크한 경우에만 연결한다. 기존 파일 제출본 UI/테스트도 유지한다.

## 데이터 변경과 분담

루트가 V11 마이그레이션을 소유한다. 기존 letter_version의 상태 제약 확장+confirmed_at/parent_letter_id와 같은 지원/소유자 복합 FK, 상태/시각 CHECK를 추가한다. 기존 submitted_document의 문서 FK 컬럼은 nullable로 확장하고 letter_version_id 복합 FK를 추가한다. 정확히 한 출처 CHECK와 확정본 kind=COVER_LETTER CHECK. 기존 파일 행은 그대로 유효하다. 확정 상태는 애플리케이션 트랜잭션에서 확인하며 확정 후 변경 API를 허용하지 않는다. 새로운 화면 전용 테이블/파일 복제는 없다.

담당1 letters 백엔드/관련 테스트(확정·fork·계산), 담당2 documents 백엔드/관련 테스트(제출본 출처 확장), 담당3 frontend 전체/관련 테스트(화면·BFF·클립보드·제출 연결). 공통 계약/DDL/통합 검증·인수인계·Git은 루트가 담당한다. 새 의존성·버전 변경 없이 기존 도구로 검증한다.
