# 파일·기본 문서·실제 제출본 계약 (F07/F08)

로컬 PDF/DOCX 텍스트 추출은 [로컬 문서 추출 구현 계약](local-document-extraction-contract.md)과 V14를 따른다. 설계 배경은 [통합 설계](content-extraction-plan.md)에 둔다. 백엔드 파서·작업 API·DDL 코드는 있으며, 화면까지 통합하고 실행 검증했다. 실제 로그인 브라우저 조작은 미검증이다. 아래 파일 보관·버전·실제 제출본 계약은 원본 바이트와 정확한 버전 참조를 유지하고, 추출 성공과 파일 READY를 같은 수명으로 보지 않는다.

V11의 [확정·제출본 확장 계약](letter-confirmation-contract.md)은 아래 파일형 제출 계약에 letterVersionId 출처와 nullable 파일형 응답을 추가한다. 현재 제출 출처는 documentVersionId/fileId/letterVersionId 중 정확히 하나이며, 확정 자기소개서 연결에 관해서는 확장 계약을 우선한다.

2026-12-20. 사용자 확정: PDF·DOCX, 파일당10MB(10MiB, 10,485,760바이트). 로컬 비공개 Docker 볼륨에 보관한다. 기본 목록 제거는 숨김이며 과거 버전/제출본을 삭제하지 않는다. 자동 만료·영구 삭제·백업·AI 분석은 이 파일 보관 범위가 아니다. 내용 추출은 [로컬 문서 추출 구현 계약](local-document-extraction-contract.md)을 따르며, 파일 헤더/ZIP 구조 검사가 추출 성공을 뜻하지 않는다.

2026-12-21 후속 확장: 공통 파일 업로드/다운로드는 [문항 캡처](preparation-contract.md)의 PNG/JPEG도 처리한다. 기본 이력서·자기소개서와 실제 제출 문서의 연결은 계속 PDF/DOCX만 허용한다. 캡처를 문서 버전으로 잘못 등록하지 않는다.

## 파일

- POST `/api/files`: multipart `file`1개, `requestId` UUID. 로그인·CSRF 필수. 성공201 `FileInfo={id,originalName,mediaType,size,createdAt}`. 파일명/declared MIME만 신뢰하지 않고 서버에서 PDF header/DOCX 구조·실제 바이트 수를 검사한다. 파일마다 서버 storageKey, READY 이전 다운로드 금지.
- GET `/api/files/{id}`: 소유한 READY 파일만 attachment로 스트리밍. 원래 파일명은 안전한 Content-Disposition으로만 사용하고 저장 경로는 반환하지 않는다. private/no-store·nosniff, 다른 사용자/미존재/미준비404.
- 파일 상태 UPLOADING→READY 또는FAILED. READY는 불변. 동일 owner/requestId의 READY 재시도는 입력 파일의 이름·검증 형식·길이·checksum이 같을 때 같은ID, 다르면409 REQUEST_CONFLICT. UPLOADING은409 UPLOAD_IN_PROGRESS, FAILED는409 UPLOAD_FAILED이며 새 업로드 시도로 재시작한다. 파일 저장/DB 사이 실패는 보상 처리하고 실패 행을 유지한다. 프로세스 강제 종료의 stale UPLOADING/미참조 객체 정리는 후속 운영 기능이다.
- 오류400 INVALID_FILE,413 FILE_TOO_LARGE,415 UNSUPPORTED_FILE,404 FILE_NOT_FOUND,503 FILE_STORAGE_UNAVAILABLE. 표준 ProblemDetail `status,code,detail`, 내부 경로/원문/비밀값 노출 금지.
- 내부 공유 입력 포트 `files.application.ReadyFileQuery.requireReady(ownerId,fileId)`는 READY `FileInfo`만 반환한다. 파일을 열거나 DB entity를 다른 애플리케이션에 전달하지 않는다.
- READY 기록의 DB 커밋 응답만 유실되면 재조회해 저장된 결과를 반환하며 원본을 삭제하지 않는다. DB 상태조차 확인할 수 없으면503과 함께 파일을 보존하고 후속 재시도/운영 조정에 맡긴다. DB·파일시스템의 분산 원자성을 보장하는 설계는 아니다.

## 기본 문서

`kind=RESUME|COVER_LETTER`, 표시명 title1~200자. 새 파일로 교체하면 immutable 새 버전, 기존 바이너리를 덮어쓰지 않는다. 소유자는 CurrentUser로 결정한다.

| 경로 | 요청 | 결과 |
|---|---|---|
| POST `/api/documents` | `{requestId,kind,title,fileId}` | 201 DocumentView. 첫 버전과 컨테이너 원자 생성 |
| GET `/api/documents?page=0&size=20` | size1~100 | Page<DocumentView>, 숨긴 문서 제외 |
| GET `/api/documents/{id}` | | DocumentView, 숨김/타인404 |
| POST `/api/documents/{id}/versions` | `{requestId,fileId,revision}` | 201 `{documentId,revision,version:VersionView}` |
| GET `/api/documents/{id}/versions?page=0&size=20` | | Page<VersionView>, 최신 번호 순 |
| DELETE `/api/documents/{id}` | CSRF | 204 목록 숨김. 반복 숨김도204, 파일/버전 보존 |

`DocumentView={id,kind,title,inLibrary,revision,latestVersion,createdAt,updatedAt}`.
`VersionView={id,documentId,versionNo,file:FileInfo,createdAt}`.
`Page={items,page,size,totalElements,totalPages}`.

생성의 동일 요청 키는 같은 정규화 kind/title/최초file이면 같은 문서ID와 현재 DocumentView를 반환한다. 다른 입력409 REQUEST_CONFLICT. 버전 추가는 document row lock/expected revision으로 직렬화한다. 동일 문서/요청 키·같은 file이면 해당 immutable 버전 반환, 다른 file409. 다른 요청 키의 stale revision409 REVISION_CONFLICT. 숨긴 문서에 새 버전 추가는404. 처음 컨테이너와 첫 버전이 함께 생성돼야 하며 실패 시 부분 문서가 남지 않는다.

## 실제 제출본

2026-12-28 브라우저 추가 검증: `node scripts/check-submission-browser.mjs` Chrome16조건 PASS/FAIL0. 준비 중 보관 차단/지원 완료 기록, 현재와 별개인 제출 당시 공고, 최신v2와 분리된 제출v1 선택·400 뒤 동일 키 재시도·새로고침 복원, 사용 확인 재설정, 확정본만 선택·배타 참조·상세 열람·두 역할 보존을 합성 API로 검증했다. 다운로드는 href만 검사하며 실제 Google/DB/파일 바이너리/채용 사이트 제출을 대신하지 않는다. 확정본 출처 확장은 [확정 계약](letter-confirmation-contract.md)을 따른다.

- GET `/api/applications/{id}/submitted-documents` → `{items:SubmittedDocumentView[]}`. 소유자·휴지통 검사, 준비 중이면 빈 목록 가능.
- POST 같은 경로: `{requestId,kind,documentVersionId?,fileId?}`. source 둘 중 정확히 하나. SUBMITTED 지원에만 보관하며 준비 중은409 APPLICATION_NOT_SUBMITTED. 기존 버전의 kind/소유자와 READY 파일을 검사한다.
- documentVersionId는 지정한 immutable 버전에 고정한다. fileId는 제출용 새 파일로서 document(inLibrary=false)와 version1과 제출 참조를 같은 트랜잭션으로 생성한다. 기본 목록에 자동 추가하지 않는다.
- 성공201 `SubmittedDocumentView={id,applicationId,kind,documentId,documentVersionId,versionNo,documentTitle,file:FileInfo,createdAt}`. 각 지원/kind에1개. 같은 owner/요청 키·같은 입력은 같은 결과, 다른 입력409 REQUEST_CONFLICT. 다른 요청 키로 이미 보관된 kind 교체 시409 SUBMITTED_DOCUMENT_EXISTS. 정정은 후속으로 두며 조용히 덮어쓰지 않는다.
- 제출본 보관은 지원 상태/제출 당시 공고를 바꾸지 않는다. 기본 문서를 교체/숨겨도 제출 참조·다운로드 파일은 유지된다. 실제 파일 연결만 구현하며 AI 생성 자기소개서 버전 연결은 후속이다.

## 저장·검증 경계

V5 파일, V6 문서/버전/제출 참조. 파일/문서/지원의 복합 owner FK로 소유권 일치 보장, 원문 바이너리는 비공개 볼륨에 두고 DB에는 메타데이터/참조만 둔다. READY 전 링크 금지. 문서의 kind는 고정한다. 새 기본 문서와 제출용 hidden 문서의 차이는 in_library이며 별도 화면용 파일 저장소를 만들지 않는다.

Frontend는 파일 업로드와 메타데이터 작업을 분리해 성공한 fileId를 유지하고 실패 시 중복 업로드를 줄인다. 파일 선택 변경 시 새 upload requestId, 네트워크 재시도는 같은 키, UPLOAD_FAILED만 명시적으로 새 시도한다. 이력서/자기소개서 분류와 실제 제출 체크를 받고 서버 성공 전 완료 표시를 하지 않는다. binary proxy는 지정 UUID 경로만 허용하고 인증/CSRF·스트림 크기를 제한한다. 현재 JSON proxy로 파일을 base64 전송하지 않는다.

추출은 소유한 정확한 `documentVersionId`의 READY PDF/DOCX만 입력으로 받는다. 숨긴 기본 문서와 제출 전용 문서의 과거 버전도 허용하며, 단독 `fileId`는 받지 않는다. 원본은 기존 소유자 다운로드로 열고, 추출·검토는 문서/버전/파일/제출 참조를 바꾸지 않는다. 숨긴 뒤에도 정확한 옛 버전의 소유자 조회는 유지한다. 계약상 `/documents`의 현재/버전과 파일형 제출본에서 추출 화면으로 연결한다. 화면·BFF를 통합하고 실행 검증했다. 상세 작업·미리보기·검토 규칙은 [로컬 문서 추출 구현 계약](local-document-extraction-contract.md)을 따른다.
