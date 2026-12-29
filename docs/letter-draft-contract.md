# 기본 문서 선택·직접 작성 초안 계약 (F07)

2026-12-30 선택 화면 개선: '지원 서류 선택'에서 파일명과 저장 상태를 우선 표시하고, 현재 최신 파일은 '이 파일 선택'으로 명시적으로 고른다. '이전 파일 보기'에서 과거 파일도 선택할 수 있다. 어떤 경로든 기존 정확한 documentVersionId와 선택 저장 API를 사용하며 자동 최신 선택/자동 저장은 없다. 숨긴 선택 유지·지원 완료 읽기 전용·실패 후 선택/revision 보존은 유지한다. 프론트234개/lint/typecheck/build 및 합성 브라우저의 최신/과거 선택·실패/재시도·재조회·숨김/읽기 전용·모바일 확인 PASS.

이 문서는 V9/V10 단계의 기본 계약이다. 현재 확정 상태·confirmedAt/parentLetterId·확정/fork API·복사·제출본 연결은 [V11 확장 계약](letter-confirmation-contract.md)이 추가하며, 아래의 ‘후속’ 표기와 DRAFT 전용 DTO 설명보다 확장 계약을 우선한다.

2026-12-21. 기본 문서의 특정 버전을 지원 준비에 선택하고, 현재 공고/확인한 문항/선택 버전을 고정한 직접 작성 초안을 검토·중간 저장한다. 외부 AI·문서 내용 추출·자동 판독·최종 확정/복사·제출본 연결은 후속이다. 실제 생성된 것처럼 임의 답변을 채우지 않는다.

## 기본 문서 선택

GET/PUT `/api/applications/{id}/preparation/sources`. 로그인·서버 CurrentUser 소유자, 쓰기 CSRF/Origin. GET200 `SourceSelectionView={applicationId,submissionStatus,revision,sources:SourceView[]}`. revision은 기존 preparation_revision이다. 기존 PreparationView는 바꾸지 않는다.

`SourceView={kind,documentId,documentVersionId,versionNo,documentTitle,inLibrary,file:FileInfo}`. kind RESUME/COVER_LETTER, 정렬 kind 오름차순. 파일/문서/버전은 기존 구조와 READY 조회 포트를 재사용한다. 별도 파일 사본을 만들지 않는다.

PUT `{revision,sources:[{kind,documentVersionId}]}`. 0~2개·역할별1개, 누락 역할은 선택 해제. 빈 배열 가능. 현재 역할→버전과 같으면 오래된 revision/SUBMITTED에도 변경 없이 현재 view를 반환한다. 변경 시 준비 중+정확한 preparation revision 필수, 지원 행 잠금 아래 전체 선택을 원자 교체하고 preparation_revision만1회 증가한다. 기존 지원 제출 revision·updatedAt·공고 스냅샷은 유지한다.

새 선택은 소유한 보이는 기본 문서의 같은 kind·READY PDF/DOCX 버전만 가능하다. 이후 기본 문서를 교체해도 선택 버전은 자동 갱신하지 않는다. 문서를 숨겨도 기존 선택/다운로드는 유지하고 inLibrary=false로 표시한다. 이미 선택된 숨긴 버전을 그대로 유지하며 다른 역할만 바꾸는 것은 허용한다. 숨긴 문서의 새 버전 선택은404 DOCUMENT_VERSION_NOT_FOUND. 새 선택은 document 행도 정해진 ID 순서로 잠그고 visibility를 검사해 동시 숨김과 직렬화한다.

소유자/휴지통 확인이 먼저다. 400 INVALID_SOURCE_SELECTION,404 APPLICATION_NOT_FOUND/DOCUMENT_VERSION_NOT_FOUND,409 REVISION_CONFLICT/PREPARATION_CLOSED. 파일 실패는 기존 안전한 FileFailure 응답. GET은 부분 실패를 빈 선택으로 숨기지 않는다.

공유 입력 포트 `preparationsources.application.SelectedSourceQuery.selected(ownerId,applicationId)`는 List<SourceView>를 반환한다. 조회가 호출자의 트랜잭션에서 분리되지 않아야 초안 생성의 지원 행 잠금과 일관된 선택을 읽을 수 있다. 별도 REQUIRES_NEW 읽기나 mutable 전역 저장소를 만들지 않는다.

## 직접 작성 초안

공통 경로 `/api/applications/{applicationId}/letters`.

- POST `{requestId,preparationRevision}` →201 LetterView. 준비 중+정확한 preparation revision, 현재 활성 문항1~30개가 전부 확인됨이 필요하다. 문서 선택은0~2개 가능하다. 새 빈 답변의 DRAFT/MANUAL을 만들며 공고5개 필드·문항 문구/순서/제한·선택한 정확한 문서 버전을 같은 트랜잭션에서 고정한다. 지원 행 잠금과 DB 유일키 `(application_id,request_id)`를 사용한다. 같은 키/같은 preparationRevision 재시도는 기존 초안을 반환하며 이후 상태/준비 변경으로 새 스냅샷을 만들지 않는다. 같은 키에 다른 값409 REQUEST_CONFLICT. 생성은 지원 제출/준비 revision을 바꾸지 않는다.
- GET `?page=0&size=20` →200 Page<LetterSummary>, size1~100. 목록은 최신 createdAt DESC/id, 긴 본문 제외.
- GET `/{letterId}` →200 LetterView. 같은 지원·소유자·휴지통 검사. 타 지원/타인/미존재404 LETTER_NOT_FOUND.
- PUT `/{letterId}/answers` `{revision,answers:[{questionId,text}]}` →200 LetterView. 스냅샷 문항 ID 전체와 정확히 같고 중복이 없어야 한다. 배열 순서는 의미가 없다. text 필수·빈 문자열 허용·문항당 최대20000자, CRLF/CR은 LF로 정규화하고 나머지 내용/공백은 보존한다. NUL 등 제어 문자는 LF/TAB 외 거부한다. 같은 답변이면 오래된 revision/SUBMITTED에도 변경 없이 현재 view. 변경은 준비 중+현재 초안 revision 필수, 지원 행→초안 행 순서로 잠그고 답변 전체/초안 revision+updatedAt을 원자 갱신한다. 지원 제출/준비 revision·고정 공고/문항/문서 참조는 바꾸지 않는다.

`LetterView={id,applicationId,origin:"MANUAL",status:"DRAFT",revision,preparationRevision,posting:{companyName,postingTitle,sourceUrl,jobDescription,qualifications},inputs:LetterInputView[],answers:LetterAnswerView[],createdAt,updatedAt}`.

`LetterInputView={kind,documentId,documentVersionId,versionNo,documentTitle,file:FileInfo}`. documentTitle은 초안 생성 시 표시명을 고정한다. FileInfo는 불변 파일 메타데이터. `LetterAnswerView={questionId,position,prompt,limitValue,limitUnit,spacePolicy,text}`는 당시 문항 스냅샷+현재 초안 답변이다.

`LetterSummary={id,applicationId,origin:"MANUAL",status:"DRAFT",revision,preparationRevision,questionCount,inputCount,createdAt,updatedAt}`. Page는 기존 items/page/size/totalElements/totalPages.

400 INVALID_LETTER,404 APPLICATION_NOT_FOUND/LETTER_NOT_FOUND,409 REQUEST_CONFLICT/REVISION_CONFLICT/PREPARATION_CLOSED/QUESTIONS_NOT_CONFIRMED. 새 생성에서 문항0개 또는 확인되지 않은 문항이 있으면 QUESTIONS_NOT_CONFIRMED. 모든 요청/예상 revision은 null/음수 거부. 초안 요청/응답은8MiB로 제한하고 다른 경로의 기존 제한은 유지한다.

현재 문항이나 준비 선택을 나중에 바꿔도 이전 초안 입력은 유지된다. 현재 질문 행을 숨겨도 FK를 보존한다. 중간 저장은 공고별 제한 초과/미확인도 허용하며, 최종 글자/바이트 수 검증·확정/복사는 후속이다. 최종본 또는 AI 생성 결과로 표시하지 않는다. SUBMITTED는 읽기/무해한 재시도만 가능하다.

## 데이터와 화면

V9 `preparation_source`는 현재 지원/역할/문서 버전 선택, V10 `letter_version`/`letter_input`/`letter_answer`는 독립 초안과 그 당시 입력/답변이다. 기존 지원/문서/문항과 소유권·부모를 복합 FK로 일치시킨다. 화면용 별도 저장소가 아니라 현재 선택과 고정 이력의 다른 수명을 보관한다. 물리 삭제 API는 이번에 추가하지 않는다.

`/applications/{id}/preparation/sources`에서 특정 문서 버전을 고르고 저장한다. 기존 숨긴 선택은 유지 표시/다운로드/해제 가능하다. `/applications/{id}/letters`에서 직접 작성본 생성/목록, `.../letters/{letterId}`에서 당시 공고·문항·선택 파일과 답변을 검토·중간 저장한다. 실패/충돌 시 입력 유지, 명시적 재조회 시 작성 손실 확인. 새 파일 업로드는 기존 `/documents` 흐름을 재사용한다.

선택 저장 API·초안 저장 API·화면을 별도 worktree로 병렬 구현하고 통합 담당이 DDL/공유 계약/결합 HTTP 검증과 최종 검토를 맡는다. 새 의존성·버전·실행 환경은 추가하지 않는다.
