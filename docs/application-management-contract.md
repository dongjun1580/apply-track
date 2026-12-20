# 지원 내용 수정·휴지통·복구 (F02)

2026-12-21. 현재 지원 정보만 수정하고 당시 초안/확정본/실제 제출 기록을 보존한다. 기존 V1~V11의 job_application.revision/trashed_at을 재사용하며 새 스키마/의존성은 없다. 영구 삭제·자동 비우기·제출일/상태 정정은 이번 범위 밖이다.

## API와 상태

기존 로그인 소유자/Origin/CSRF 규칙을 유지한다. 지원 PUT 요청과 지원 응답은1MiB, 기존 생성 POST 요청은256KiB 제한을 유지한다. 타인/없는 지원은404 APPLICATION_NOT_FOUND. 쓰기는 지원 행 잠금과 현재 revision으로 원자 처리해 준비/초안/제출 참조 작업의 지원 행 잠금과 직렬화한다. 기존 생성·상세·제출 확인 JPA 구조를 유지한다.

- PUT `/api/applications/{id}` `{revision,companyName,postingTitle,sourceUrl,jobDescription,qualifications,memo,deadline}` →200 기존 ApplicationView. 현재 수정 가능한 필드 전체 교체. revision은0이상 필수, deadline은 명시한 유효 객체 필수. 회사/공고명 필수, 나머지 텍스트/URL은 null로 지울 수 있다. 정규화·길이·URL·시각 정밀도 규칙은 기존 등록과 동일하게 재사용한다. 요청의 owner/status/submittedPosting/requestId 등 서버 필드는 변경할 수 없다.
- PREPARING/SUBMITTED 모두 현재 공고와 메모 수정 가능. 저장된 정규화 내용과 같으면 stale revision이어도 현재 view를 변경 없이 반환한다. 실제 변경은 정확한 revision 필수, 지원 revision+1/updatedAt만 갱신. 생성 requestId/registrationFingerprint/createdAt, 제출 상태/제출일/제출 당시 공고, 준비 revision, 문서/문항/초안/확정본/제출본 참조는 유지한다. 실패/충돌은 기존값 전체 유지. 휴지통 지원의 수정은404.
- DELETE `/api/applications/{id}?revision=N` →204 휴지통 이동. revision은0~Long.MAX_VALUE ASCII 정수, 정확한 키1개만. 준비 중/지원 완료 모두 가능. 행은 삭제하지 않고 trashedAt/updatedAt/revision+1만 갱신한다. 이미 휴지통이면 유효한 stale revision에도204(시각/revision 불변). 활성 지원의 stale revision은409. 정상 목록/상세/수정/제출·준비·초안·제출본 조회/쓰기에서 휴지통은404. 기존 공통 파일/기본 문서 라이브러리는 별도 자원으로 유지한다. 등록 요청 키 재시도도 휴지통 지원을 정상 view로 반환하지 않고404.
- POST `/api/applications/{id}/restore` `{revision}` →200 기존 ApplicationView. 휴지통이면 정확한 revision에서 trashedAt=null/updatedAt/revision+1. 이미 활성 지원이면 유효한 stale revision에도 현재 view를 변경 없이 반환한다. 상태/제출일/스냅샷/참조는 보존한다. 복구는 정상 목록에 다시 나타나게 할 뿐 지원 상태를 바꾸지 않는다.
- GET `/api/applications/trash?page=0&size=20` →`{items:TrashedApplicationSummary[],page,size,totalElements,totalPages}`. size1~100, page0~2147483647. 허용 키 page/size 각1개, ASCII 정수만, 중복/빈/잘못된 값/알 수 없는 키400. 로그인 소유자의 trashedAt!=null만 DB에서 요약 projection/총개수/페이지, trashedAt DESC/id ASC. 긴 본문 제외. 요약은 `{id,companyName,postingTitle,submissionStatus,submittedOn,revision,trashedAt}`. revision/trashedAt은 복구 명령의 기준이다. 일반 목록 계약은 바꾸지 않는다.

잘못된 edit/restore 입력400 기존 INVALID_APPLICATION, 충돌409 REVISION_CONFLICT. DELETE 잘못된 쿼리도400 INVALID_APPLICATION. 소유자/휴지통 검사는 현재 업무 계약과 동일하게 수행하고 예상 실패를500이나 빈 목록으로 숨기지 않는다. Clock 시각은 서버에서 결정하고 마이크로초 정밀도를 유지한다. 요청 키/내용 비교가 필요한 기존 생성 지문은 수정 후에도 원래 등록 입력과 비교한다.

## 화면/BFF

- 활성 상세에 ‘지원 내용 수정’·‘휴지통으로 이동’을 추가한다. `/applications/{id}/edit`에서 현재값을 읽고 모든 필드를 수정한다. 준비 중/지원 완료 공통으로 제공하되 제출 상태·제출일·제출 당시 공고는 편집하지 않는다. 지원 완료의 현재 공고를 고쳐도 제출 당시 공고/기존 자기소개서는 유지된다고 설명한다.
- 수정 실패 시 작성 내용/기준 revision을 유지하고 같은 명령 재시도.409에서는 입력을 유지하고 명시적인 최신값 재조회/취소를 제공하며 재조회 전 미저장 변경 폐기를 확인한다. 로딩·저장 중 다른 지원으로 이동하면 이전 응답을 반영하지 않는다. 성공 응답의 id/정규화 내용 검증 후 상세로 이동한다. 저장 전 성공으로 표시하지 않는다.
- 휴지통 이동은 사용자 버튼+명시적 확인 후 수행한다. 실패/응답 유실에서 원래 revision을 유지하고 재시도한다. 성공204 후 목록으로 이동한다.409이면 최신 상세 재조회 안내. 작성 중 입력이 있는 편집 화면에는 휴지통 버튼을 두지 않고 상세에서만 이동한다.
- `/applications/trash`에 이름/공고/기존 제출 상태/휴지통 이동 시각과 복구 버튼을 표시한다. 정상 목록에 휴지통 링크, 휴지통에 정상 목록 링크를 둔다. 성공한 복구만 제거·재조회하고 실패는 목록/기준 revision을 유지해 재시도한다. 복구204로 가정하지 않고200 ApplicationView 검증. 페이지를 URL에 보존하며 오류는0건과 구분한다. 영구 삭제 버튼은 없다.
- BFF는 PUT/DELETE/restore/trash 목록을 정확한 경로/메서드/쿼리로만 중계한다. 쿠키/CSRF/Origin/기존 크기 제한 유지. 기존 POST 생성/GET 상세/목록/제출/준비/파일/초안 경로를 깨지 않는다. server-only 비밀 설정이나 테스트 로그인 우회는 추가하지 않는다.

## 분담과 검증

Cursor API: applications 모듈 및 관련 테스트. Cursor Grok UI: frontend 관련 화면/BFF/헬퍼/테스트. Cursor 문서: README/API/개발/구현 대응표/물리 모델의 관련 부분만 초안. 루트: 공통 계약·diff 검토·별도 결합 테스트/HTTP·컨테이너 검증·인수인계/Git.

실제 PG 검증은 수정 후 등록 키 재시도·stale 동일 내용/충돌·지원 완료 스냅샷 보존·휴지통/복구 재시도/상태·DB 페이지/타인 제외·동시 수정/삭제/복구를 포함한다. 결합 검증은 실제 문서/초안/확정본/제출본을 만든 지원을 수정→휴지통→자식 API404→복구→같은 참조/바이트/당시 입력 유지로 확인한다. Node/BFF는 요청/응답/경로·revision·쿼리·권한 전달·실패 입력 유지 계약을 검증한다. 실제 로그인 브라우저 조작은 별도 미검증 범위로 구분한다.
