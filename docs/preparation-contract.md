# 문항 캡처·확인 계약 (F07)

후속 자동 판독은 [통합 설계](content-extraction-plan.md)·[문항 캡처 판독 검토](capture-recognition-design.md)를 따른다. 현재는 설계만이며 OCR 엔진 미선택·미연결, `automaticExtractionAvailable=false`와 직접 입력 흐름을 유지한다.

2026-12-21. 지원 상세의 준비 중 지원에서 캡처를 보관하고 문항을 직접 입력·수정·확인한다. 자동 판독/AI 연결은 아직 없으며 읽힌 문항이나 성공 결과를 꾸미지 않는다. 사용자 확정: PNG·JPG/JPEG, 이미지당 최대10MB(구현10MiB). WebP는 포함하지 않는다. 기존 PDF/DOCX 기본 문서 정책은 유지한다.

## 저장과 상태

기존 `file_asset`을 캡처도 공유한다. 새 `question_capture`는 지원/파일/표시 순서/업로드 요청을 연결하고, `question`은 반복 문항의 ID/표시 순서/현재 문구/제한/확인을 저장한다. 두 자원은 목록에서 제거 시 숨기며 물리 파일과 문항 ID를 유지한다. 실제 자기소개서 작성 버전과 생성 입력 스냅샷은 후속이다.

기존 `job_application`에 독립 `preparation_revision`을 추가한다. 지원 제출 상태를 관리하는 JPA revision은 준비 편집으로 바꾸지 않는다. 모든 준비 쓰기는 지원 행을 잠그고 소유자/휴지통/준비 중과 예상 preparation revision을 검사한다. SUBMITTED 지원에서는 읽기만 가능하다. 소유자/지원 관계는 복합 FK로 강제한다.

## API

공통 경로 `/api/applications/{applicationId}/preparation`, 서버 CurrentUser 소유자, 로그인/쓰기 CSRF 필수.

준비 JSON 요청/응답은1MiB로 제한한다. 문항30개·각5000자의 한글·JSON 이스케이프를 수용하기 위한 상한이다. 다른 기존 JSON 요청 제한은 유지한다.

이미지 파일은 확장자·실제 시그니처·Java 표준 ImageIO 디코더 형식과 픽셀 데이터를 검사한다. 디코딩 전에 가로/세로 각각30000픽셀 이하·총40000000화소 이하를 확인한다. 원본 바이트와 checksum을 그대로 보관하며 이미지 변환/문자 판독은 하지 않는다. 검사 자원은 닫고 임시 이미지는 해제한다. [JDK ImageReader](https://docs.oracle.com/en/java/javase/25/docs/api/java.desktop/javax/imageio/ImageReader.html)와 메모리 이미지 스트림을 사용하므로 새 이미지 라이브러리는 추가하지 않는다.

- GET 공통 경로 →200 PreparationView. 없는/타인/휴지통 지원404 APPLICATION_NOT_FOUND. 캡처/문항이 없으면 빈 배열, revision0.
- POST `.../captures` `{requestId,fileId,revision}` →201 `{captureId,preparation:PreparationView}`. READY 캡처 이미지만 허용한다. 최대20개, 순서는 서버에서 마지막+1. `(application_id,request_id)` 유일. 같은 키/같은 파일 재시도는 같은 captureId와 현재 view, 다른 파일409 REQUEST_CONFLICT. 재시도는 예상 revision보다 먼저 검사하며 제거된 캡처를 복원하지 않는다. 같은 파일을 새 키로 중복 연결하면409 CAPTURE_EXISTS.
- DELETE `.../captures/{captureId}?revision=N` →200 PreparationView. 소유자·같은 지원 검사 후 숨김. 이미 숨긴 같은 캡처는 현재 view(다시 숨김/증가 없음). 타인/다른 지원/미존재404 CAPTURE_NOT_FOUND. 파일 자체 삭제 없음.
- PUT `.../questions` `{revision,questions:QuestionInput[]}` →200 PreparationView. 최대30개, 빈 배열로 중간 저장 가능. 문항 전체를 한 트랜잭션으로 저장한다. 배열 순서가1부터 position이 된다. 각 질문은 클라이언트 생성 UUID id를 유지해 재정렬/수정해도 정체성이 변하지 않는다. 다른 지원이 사용한 ID는400 INVALID_PREPARATION. 빠진 질문은 숨김, 같은 지원의 기존 ID는 수정/복원 가능하다. 원문/제한/확인을 포함한 현재 내용과 입력이 같으면 revision이 오래됐어도 읽기 재시도 성공으로 현재 view를 반환한다. 다르면 준비 중+정확한 revision이 필수이며409 REVISION_CONFLICT. 새 작업은 revision을1회 증가한다. 이후 변경된 옛 입력을 자동으로 다시 적용하지 않는다.

`PreparationView={applicationId,submissionStatus,revision,automaticExtractionAvailable:false,captures:CaptureView[],questions:QuestionView[]}`.

`CaptureView={id,position,file:FileInfo,createdAt}`. FileInfo는 기존 파일 계약과 같다. `QuestionView={id,position,prompt,limitValue,limitUnit,spacePolicy,confirmed}`.

`QuestionInput={id,prompt,limitValue,limitUnit,spacePolicy,confirmed}`. id UUID필수, prompt앞뒤 공백 제거 후1~5000자. limitValue는 null 또는1~100000 정수, limitUnit은 CHARACTERS/BYTES/UNKNOWN. 값이 null이면 단위는UNKNOWN, 값이 있으면 CHARACTERS/BYTES 중 하나다. spacePolicy는 INCLUDED/EXCLUDED/UNKNOWN. confirmed는 필수 boolean. 모르는 제한/공백 계산법은 UNKNOWN으로 저장하고 추정하지 않는다. 바이트 인코딩과 답변 글자수 계산은 이후 답변 편집 계약에서 정한다.

공통400 INVALID_PREPARATION,409 REVISION_CONFLICT/PREPARATION_CLOSED/CAPTURE_LIMIT_REACHED. 파일404/형식400은 안전한 오류로 전달한다. 예상 revision은 null/음수 불가. 같은 내용/이미 처리된 요청 재시도는 휴지통 검사 뒤, 새 쓰기 여부/현재 revision 검사 전에 처리한다.

## 화면과 검증

지원 상세에서 준비 화면으로 이동한다. 캡처 업로드 후 별도 연결에 실패하면 업로드 fileId/요청 키를 유지한다. 원본은 인증된 `/api/files/{uuid}` attachment 다운로드로만 제공하고, 브라우저에서 선택한 파일은 임시 object URL로 미리볼 수 있으나 해제한다. 저장된 이미지는 다운로드 링크로 제공한다. 외부 공개 이미지 URL을 만들지 않는다.

문항 요약에서 수정하기로 문구·제한·공백 기준과 삭제·순서 조정을 연다. 개별 확인 체크 없이 문항 저장으로 전체를 확인한다. 편집 중 변경된 문항은 저장 전까지 미확인이다. 저장 실패 시 작성값을 유지하고409는 명시적 새로 조회로 처리하며 서버 결과로 덮어쓰기 전에 확인한다. 자동 판독은 준비되지 않았음을 표시한다. 준비 저장만으로 지원 완료로 바꾸지 않는다.

통합 담당은 V7/공통 계약/결합 HTTP·DB·파일 검증, 파일 담당은 기존 파일 어댑터의 이미지 검증, 준비 담당은 준비 API/저장, 화면 담당은 화면/BFF를 독립 worktree로 구현한다. 새 의존성·실행 환경 없이 기존 스택을 유지한다.
