# 공고 본문 붙여넣기 (F06, 2026-12-27)

사람인 API 신청 승인이 대기 중이므로 기존 `/applications/new`에서 주소·직접 입력·로그인 후 준비 중 저장을 유지하면서 본문 입력→후보 확인→선택 반영을 추가한다. 로컬 규칙 기반 정리이며 AI·API·외부 전송을 사용하지 않는다. 새 서버/DB/라이브러리·자동 제출은 없다.

- 본문 최대20000 UTF-16자, CRLF/CR만 LF로 정규화한다. 빈 글·허용하지 않는 제어문자·길이 초과는 오류이고 기존 입력은 보존한다. 원문을 조용히 자르지 않는다.
- 상세 업무 후보에는 정규화한 **본문 전체**를 보관한다. 명확한 회사명/기업명·공고 제목/공고명·자격 요건/지원 자격·마감일 라벨만 별도 후보로 분리한다. 라벨 없는 회사/제목을 추정하지 않는다. 중복 라벨·회사200/제목300자 초과는 해당 후보를 비워 경고한다.
- 자격 요건은 해당 명확한 구간만 가져오며 다음 업무/우대/근무조건/복지/전형/지원방법 등의 제목에서 끝낸다. 여러 자격 구간은 임의로 합치지 않는다. 전체 본문은 상세 업무에 보존된다.
- 마감은 라벨 값이 온전한 `YYYY-MM-DD`, `YYYY.MM.DD`, `YYYY/MM/DD`일 때 유효 달력 날짜를 DATE로 제안한다. 상시 채용/상시 모집의 온전한 값만 OPEN. 시간·기간·상대 날짜·채용시 마감·애매한 값은 UNKNOWN/직접 확인이며 날짜만 잘라 시간을 잃지 않는다.
- 후보는 미리보기일 뿐이다. 사용자가 반영할 필드를 선택하고 원문 확인을 표시한 뒤 눌러야 기존 편집란에 반영한다. 빈 후보와 선택하지 않은 필드는 기존 값을 보존한다. 기존 값이 바뀌면 먼저 확인한다. 저장은 기존 버튼/인증/멱등키 정책을 재사용한다.
- 붙여넣기 변경/비우기는 미리보기·확인을 무효화한다. 적용·본문 편집·직접 입력 전환은 진행 중 API 조회를 abort/세대 무효화해 늦은 응답이 덮지 못하게 한다. 응답을 못 받은 저장 요청이 있으면 해당 요청을 보존하며 저장 중 편집/적용은 차단한다. 자동 저장하지 않는다.
- 원문/후보는 현재 화면 메모리에만 보관한다. 파일·localStorage·로그·쿼리·별도 API에 보내지 않는다. 사용자가 반영한 뒤 기존 지원 저장을 누르면 그 필드만 기존 서버로 전송한다. HTML은 일반 텍스트로 표시한다.

## 담당 공통 TypeScript 계약

`frontend/src/lib/pasted-posting.ts`: `MAX_PASTED_POSTING_LENGTH=20000`; `PastedPostingDeadline = {kind:"UNKNOWN"}|{kind:"OPEN"}|{kind:"DATE",date:string}`; `PastedPostingCandidate = {text:string,companyName:string|null,postingTitle:string|null,jobDescription:string,qualifications:string|null,deadline:PastedPostingDeadline,warnings:string[]}`; `parsePastedPosting(text:string): {ok:true,candidate:PastedPostingCandidate}|{ok:false,error:string}`.

화면 담당은 별도 `pasted-posting-draft.ts`에 선택 반영/오래된 미리보기 방지를 위한 순수 함수를 두고 의미 있는 테스트를 추가한다. 파서 담당은 파서와 해당 테스트만 소유한다. 통합 담당은 기존 저장 흐름 영향·보안·실행 검사·인수인계를 확인한다.
