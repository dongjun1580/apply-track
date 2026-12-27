# 데이터 관계 설계 초안

2026-12-27 F08 V18: `letter_generation_job.reviewed_transmission_text`는 원본 문서가 아닌 사용자가 확인한 외부 전송용 글의 불변 스냅샷이다. 새 문서/테이블을 만들지 않고 기존 생성 작업의 입력 수명을 사용한다. 기존 행은 NULL로 보존하고 Gemini 정책 작업에는 필수, 수정은 trigger로 거절한다. 기존 문서·추출·수동/확정/제출본과 V1~V17을 유지한다. [검토 전송문 계약](gemini-reviewed-transmission-contract.md)을 따른다.

2026-12-27 F08: V17은 `generation_budget_month`와 `generation_budget_reservation`을 추가한다. 월 첫날(UTC)을 기준으로 앱 전체 사용액·예약액·초과 차단 여부를 원자적으로 관리한다. 예약은 생성 작업당 유일하며 같은 작업/지원/소유자 복합 FK로 연결하고 정책·가격·토큰 상한 스냅샷은 변경할 수 없다. RESERVED/HELD/SETTLED 상태로 응답 불명의 비용을 보존한다. 이는 문서 복제가 아니라 외부 호출의 비용 수명이므로 별도 테이블을 둔다. V1~V16은 유지하고 생성 정책 버전과 실패 코드 CHECK만 확장한다. [연결 계약](openai-letter-integration-contract.md)과 롤백 전용 `scripts/check-openai-budget-migration.py`를 참조한다.

2026-12-22 F08: V16의 공급자 중립 생성 작업은 `letter_generation_job`/`letter_generation_input`/`letter_generation_question`/`letter_generation_answer` 네 테이블로 구현했다. 로컬 추출과 다른 전송·비용 수명이므로 작업을 분리하고, 반복 문항/답변도 FK와 순서 유일성을 갖게 구체화했다. 입력은 소유자·문서·정확 버전·파일·검토 추출을 복합 FK로 연결하며 본문을 새 문서에 복제하지 않는다. 소유자/지원별 미종료1개 부분 유일, 요청 지문/재전송 키, claim token·세대·lease와 상태 CHECK를 둔다. `content_extraction`에는 정확 출처 유일키만 추가한다.

명시적 가져오기는 기존 편지3테이블을 재사용한다. `letter_version`의 AI는 `generation_job_id` 필수, MANUAL은 NULL이며 같은 지원/소유자의 생성 작업 FK다. 부모 없는 최초 가져오기만 작업당 유일하고, fork는 같은 생성 출처와 부모를 보존한다. V1~V15와 기존 기본 RESTRICT는 유지한다. 원본·기존 수동/확정/제출본과 부모 revision을 바꾸지 않는다. [생성 계약](ai-letter-generation-contract.md)과 [실행 검증](ai-letter-generation-validation.md)을 따르며 실제 제공자 연결은 후속이다.

로컬 문서 텍스트 추출의 물리 구현은 17절과 [로컬 문서 추출 구현 계약](local-document-extraction-contract.md)을 따른다. V14는 `content_extraction`을 추가하고 `document_version`에 정확한 파일 식별 유일키를 둔다. 기존 파일 READY·불변 문서 버전을 재사용하고 작업/불변 결과의 수명을 구분한다. V14 적용·제약/기존 이력 보존과 실행 검증을 통과했다. 캡처 OCR의 V15 확장은 18절과 [캡처 OCR 첫 구현 계약](capture-ocr-contract.md)을 따른다. 독립 스키마에서 V14→V15를 적용해 기존 검토된 문서 텍스트 스냅샷·요청 유일·출처 XOR·정확한 문서 FK를 확인하고 롤백했다. 최종 백엔드/HTTP 검증은 [캡처 OCR 검증 기록](capture-ocr-validation.md)을 따르며 실제 로그인 브라우저 조작은 미검증이다. 아래 이전 기능의 검증 이력과 구별한다.

작성·재검토: 2026-12-19, 물리 구현 갱신: 2026-12-21. 아래 전체 ERD는 개념·논리 검토안이다. 실제 물리 구현은 8절 이후에 구분했다. 기준은 [서비스 흐름](service-flow.md)과 [인수인계](project-context.md)다. 메일 테이블이 구현됐다고 해석하지 않는다. 목표 ERD의 `STAGE`는 V12 `application_stage`로 구체화하며, 상세는 15절과 [전형 단계·결과 직접 기록 계약](application-progress-contract.md)을 따른다. 목표 ERD의 `SCHEDULE`/`REVIEW_TASK`는 V13 `application_schedule`/`review_task`로 구체화하며, 상세는 16절과 [일정·할 일 직접 관리 계약](schedules-tasks-contract.md)을 따른다. 기존 지원·전형을 재사용하고 기존 V1~V12는 수정하지 않는다. V13 스키마를 적용하고 실행 검증했다. 로컬 문서 추출의 V14는 17절, 캡처 OCR의 V15는 18절에 구분하며, 기존 V1~V14는 수정하지 않는다. 상세 검증 결과는 인수인계를 따른다. 실제 로그인 브라우저 조작은 미검증이다. 실행·트랜잭션 경계는 [아키텍처 초안](architecture.md)을 따른다. 확정·제출본 출처의 V11 확장은 13절에 구분하며, 해당 흐름의 실제 PG/보안 필터 통합 검증과 기존 데이터 보존 검증을 통과했다. 지원 내용 수정·휴지통·복구는 기존 `revision`/`trashed_at`을 재사용하며 새 마이그레이션은 없다. 상세는 14절과 [지원 내용 수정·휴지통·복구 계약](application-management-contract.md)을 따른다. 독립 스키마에서 V12 기본값·FK/CHECK와 기존 V11 보존 검증을 통과했다.

## 1. 중심 구조

지원 한 건을 중심으로 공고 정보·자기소개서 문항·작성 버전·실제로 제출한 서류·전형을 연결한다. 회사·공고 URL이 같아도 별도 지원 건을 허용한다. 공고 저장은 준비 중이며 실제 제출 확인만 제출 상태를 바꾼다.

아래 ERD는 파일·작성과 메일·전형을 나누어 핵심 관계를 나타낸다. `||`는 정확히 하나, `o|`는 없거나 하나, `o{`는 없거나 여러 개다. 전체 속성과 모든 FK를 표시한 물리 ERD는 아니다. 두 그림의 동일한 이름은 같은 논리 자원이다. 노드 수가 확정 테이블 수를 뜻하지 않는다.

### 파일·자기소개서·실제 제출 서류

```mermaid
erDiagram
    OWNER ||--o{ APPLICATION : owns
    OWNER ||--o{ DOCUMENT : owns
    OWNER ||--o{ FILE_ASSET : owns
    DOCUMENT ||--|{ DOCUMENT_VERSION : versions
    FILE_ASSET ||--o{ DOCUMENT_VERSION : stores
    APPLICATION ||--o{ QUESTION_CAPTURE : receives
    FILE_ASSET ||--o{ QUESTION_CAPTURE : stores
    APPLICATION ||--o{ PREPARATION_SOURCE : selects
    DOCUMENT_VERSION ||--o{ PREPARATION_SOURCE : used_as_input
    APPLICATION ||--o{ QUESTION : asks
    APPLICATION ||--o{ LETTER_VERSION : drafts
    LETTER_VERSION ||--o{ LETTER_INPUT : fixes_inputs
    DOCUMENT_VERSION ||--o{ LETTER_INPUT : used_for_generation
    LETTER_VERSION ||--o{ LETTER_ANSWER : contains
    QUESTION ||--o{ LETTER_ANSWER : answered_by
    APPLICATION ||--o{ SUBMITTED_DOCUMENT : preserves
    DOCUMENT_VERSION o|--o{ SUBMITTED_DOCUMENT : file_source
    LETTER_VERSION o|--o{ SUBMITTED_DOCUMENT : text_source
```

### 메일·감지·전형·일정

```mermaid
erDiagram
    OWNER ||--o{ APPLICATION : owns
    APPLICATION ||--o{ STAGE : includes
    APPLICATION ||--o{ SCHEDULE : schedules
    STAGE o|--o{ SCHEDULE : contextualizes
    APPLICATION ||--o{ REVIEW_TASK : requires
    OWNER ||--o{ MAIL_ACCOUNT : owns
    MAIL_ACCOUNT ||--o{ SYNC_RUN : executes
    MAIL_ACCOUNT ||--o{ MAIL_MESSAGE : receives
    MAIL_MESSAGE ||--o{ DETECTION : yields
    APPLICATION o|--o{ DETECTION : selected_target
    STAGE o|--o{ DETECTION : stage_target
    SCHEDULE o|--o{ DETECTION : schedule_target
    REVIEW_TASK o|--o{ DETECTION : task_target
```

## 2. 저장할 정보

각 후보는 안정적인 내부 ID를 PK로 가진다. 현재 지원 도메인의 지원·소유자 ID는 UUID로 구현했고 나머지 물리 키·채번·FK는 스키마 작업에서 정한다. 소유자는 인증 방식 결정 전의 논리적 이용자이며 로그인 구현 완료를 뜻하지 않는다.

| 논리 이름 | 저장할 주요 정보와 관계 |
|---|---|
| OWNER | 이용자 식별. 아래 자원은 해당 소유자의 범위로 제한 |
| APPLICATION | 소유자, 회사, 모집명, URL, 업무·요건, 마감 구분/일시, 제출 상태, 지원일, 전체 결과, 수정 버전, 휴지통 이동 시각. 현재 선택한 자기소개서 버전은 같은 지원 건 안에서 지정 |
| FILE_ASSET | 소유자, 원래 파일명, 저장 키, 실제 확인한 형식·용량, 업로드 상태, 생성 시각. 파일은 사용 가능 상태가 된 뒤 내용 불변 |
| DOCUMENT / DOCUMENT_VERSION | 문서 종류·표시명·기본 문서 목록 노출 여부와 파일 버전 참조. 파일 교체는 새 버전. 최종 파일 업로드도 수용하며 자동으로 기본 문서 목록에 추가하지 않음 |
| QUESTION_CAPTURE | 지원 건, 파일 참조, 페이지 순서, 판독·확인 상태. 지원별 여러 캡처를 문항 판독 출처로 보관 |
| PREPARATION_SOURCE | 지원 건과 기본 문서 버전의 선택 관계. 이력서/기본 자기소개서 역할 구분 |
| QUESTION | 지원 건, 표시 순서, 현재 문항, 글자/바이트 제한, 공백 계산법, 확인 상태. 출처는 해당 지원의 캡처 묶음. 생성 버전에는 당시 문항을 따로 고정 |
| LETTER_VERSION / LETTER_ANSWER | 지원별 자기소개서 버전과 문항별 답변. 생성 중/작성 중/확정/실패, 부모 버전, 편집 충돌 검사용 revision, 생성 요청·시도 식별, 당시 공고 정보와 문항·제한 스냅샷, 생성/직접 편집 구분 |
| LETTER_INPUT | 자기소개서 버전, 문서 역할, 생성에 사용한 정확한 문서 버전. 현재 선택을 변경해도 생성 당시 참조는 유지 |
| SUBMITTED_DOCUMENT | 지원 건, 서류 종류, 실제 제출한 고정 버전 참조, 보관 시각, 정정 시 이전 기록 참조. 최신 기본 문서로 대체하지 않음 |
| STAGE | 지원 건, 단계 종류, 표시명/순서, 결과, revision. 같은 면접 단계도 별도 ID |
| SCHEDULE | 지원 건, 선택적 전형, 일시/시간대, 장소/접속 정보, 준비물, 메모, revision. 여러 일정 허용 |
| REVIEW_TASK | 지원 건, 확인할 내용, 결과 확인 링크, 미완료/완료, 완료 시각, revision. 실제 결과와 구분 |
| MAIL_ACCOUNT | 소유자, 외부 계정 식별, 연결 상태·연결 세대, 수집 진행 위치, 최근 성공 표시 시각. 자격 증명 보관은 어댑터에서 별도 설계 |
| SYNC_RUN | 대상 계정·연결 세대, 조회 시작/상한 범위, 페이지 진행, 열거 완료 여부, 시작/완료 시각, 성공/부분 실패/실패, 처리 건수 |
| MAIL_MESSAGE | 계정·제공자 메시지 ID, 제목·발신자·수신 시각, 가져오기/분석 상태·재시도 정보. 전체 본문 저장은 미정 |
| DETECTION | 메일·항목 번호, 변경 종류·근거·추출 후보 값, 선택한 지원 건/전형/일정/할 일, 승인한 값과 반영 전후 값, 검토 대기/반영/무시, 처리 요청 식별·처리자·시각 |

## 3. 관계를 나눈 이유와 대안

- 공고는 우선 지원 건 안에 확인한 정보를 보관한다. 여러 사람의 공고를 공유하는 별도 공고 카탈로그는 요구되지 않았다. URL 전역 유일성을 두지 않는다. 추출 실행 기록의 별도 저장은 실패 복구 요구에 맞춰 후속 설계한다.
- 파일 업로드는 캡처·기본 문서·실제 제출 파일에 공통으로 필요하다. `FILE_ASSET`에 저장 성공·실패와 파일 메타데이터를 모으고, 문서 버전과 지원별 캡처가 이를 참조한다. 화면별로 별도 파일 저장소를 만들거나 문항 이미지에 이력서 버전 의미를 부여하지 않는다. 문서 컨테이너는 첫 사용 가능 파일 버전과 함께 생성하여 그림의 최소 한 버전 관계를 지킨다. 실패한 업로드는 파일 상태로 남긴다.
- 기본 문서와 버전은 재사용과 과거 제출본 보존 때문에 분리한다. 사용 가능 파일의 저장 키에 새 내용을 덮어쓰지 않는다. 바이너리는 저장 어댑터에서 관리하고 DB에는 메타데이터·참조를 두는 안이다. 저장 제품은 미정이다. 파일 하나가 여러 곳에서 참조돼도 바이너리를 반드시 복제할 필요는 없다.
- 준비 문서 선택 관계는 여러 지원에 같은 버전을 사용할 수 있으므로 연결 구조로 둔다. 현재 선택인 `PREPARATION_SOURCE`와 생성 당시 입력인 `LETTER_INPUT`은 수명이 다르다. 현재 선택만 참조하는 안은 나중에 선택을 바꾸면 생성 근거가 달라지므로 사용하지 않는다.
- 문항·답변은 반복되는 값이므로 쉼표 문자열이나 고정 개수 컬럼으로 저장하지 않는다. 자기소개서 버전은 여러 문항의 확정 묶음이며, 답변은 해당 버전의 지원과 같은 지원 건의 문항에만 연결한다.
- 자기소개서 버전은 문서 이력이고 revision은 같은 초안의 동시 편집 검사용 값이다. 입력할 때마다 별도 문서 버전을 생성하지 않는다. 작성 중 버전은 revision 검사 후 수정할 수 있고 확정하면 문항별 답변·문항 문구·제한·입력을 고정한다. 확정 후 수정과 비교용 재생성은 새 버전이며 다른 문항 답변도 함께 복사해 전체 자기소개서로 확인할 수 있게 한다.
- 생성 요청 시 현재 공고 내용과 문항·제한을 스냅샷하고 정확한 입력 파일 버전을 참조한다. 완료 결과는 요청에 배정한 버전에만 저장한다. 늦게 도착한 응답은 현재 작성본을 자동 교체하지 않고 비교 후보로 남긴다. 사용자가 수정한 버전을 생성 응답이 덮어쓰지 않는다.
- 실제 제출 서류는 단순한 ‘최신 문서’ 조회가 아니다. 사용 가능한 파일 버전 또는 같은 지원의 확정 자기소개서 버전 중 하나를 고정 참조한다. 외부에서 수정한 최종 텍스트는 생성 기능을 거치지 않아도 직접 입력한 새 자기소개서 버전으로 확인·고정한 뒤 선택한다. 문서 보관이 없어도 실제 제출 상태는 기록할 수 있다.
- 면접 전 확인할 공고 정보도 고정이 필요하다. 실제 제출 확인 시 지원 건에 당시 회사·모집명·업무·요건·공고 URL의 스냅샷을 보관하는 안을 제안한다. 이후 공고 정보 수정·재추출은 현재 관리값만 바꾸며 제출 당시 내용을 덮어쓰지 않는다. 뒤늦게 서류를 추가 보관해도 이 공고 스냅샷을 다시 생성하지 않는다. 생성 시 입력 스냅샷과 실제 제출 시 공고 스냅샷은 시점이 다르다.
- 일정은 한 전형에 여러 건이 있을 수 있고 전형 미지정 일정도 허용하는 안이다. 할 일은 일정·전형 결과와 다른 완료 조건을 가지므로 분리한다.
- 메일 수집 실행과 메시지는 수명이 다르다. 여러 실행에서 같은 메시지를 볼 수 있어 메시지를 실행의 종속 복제본으로 만들지 않는다. 실행별 상세 오류 이력이 필요하면 연결 기록을 추가하는 안을 검토한다.
- 한 메일이 결과·일정 등을 함께 안내할 수 있어 감지는 여러 건이다. 연결 후보 목록은 조회로 계산하고, 사용자가 선택한 대상만 확정 관계로 기록하는 안이다.

파일은 업로드 중/사용 가능/실패, 생성 버전은 생성 중/작성 중/확정/실패처럼 필요한 상태만 둔다. 별도 메시지 브로커·범용 작업 플랫폼은 전제하지 않는다. 작업 상태를 DB에 저장하고 재시도 시 기존 요청·시도를 식별하는 구체적 방법은 아키텍처 초안에서 연결한다.

## 4. 제약과 업무 경계 제안

| 규칙 | 제약·처리 방향 |
|---|---|
| 자원 소유권과 부모 | 모든 참조 대상의 소유자가 같아야 함. 답변-문항, 현재/제출 자기소개서, 전형-일정, 감지 대상은 같은 지원 건이어야 함. 소유권 검사만으로 부모 일치를 대신하지 않음. 복합 FK/유일키와 서버 검사 적용 위치는 물리 설계에서 연결 |
| 파일 사용 가능 상태 | 업로드 성공과 저장 완료를 확인하기 전에는 생성 입력·제출 서류로 사용하지 않음. 다운로드도 소유권과 파일 상태 확인 |
| 문서 버전 | `(document_id, version_no)` 유일. 게시된 고정 버전의 내용은 변경하지 않음 |
| 문항별 답변 | `(letter_version_id, question_id)` 유일. 재생성 후보는 별도 버전 |
| 준비 문서·생성 입력 | `(application_id, role)`별 현재 선택 하나. `(letter_version_id, role)`별 당시 입력 하나. 기본 이력서/자기소개서 역할과 문서 종류를 검증 |
| 자기소개서 버전 | `(application_id, version_no)` 유일. 부모·현재 선택 버전은 같은 지원에 속함. 확정본만 제출 서류로 지정. 확정 시 답변 저장과 버전 고정을 하나의 트랜잭션으로 처리 |
| 제출 서류 | 파일 버전/확정 자기소개서 버전 중 정확히 하나 참조. 이력서에는 이력서 파일만 허용. 역할별 현행본은 하나를 지정하고 정정 시 이전 참조 보존. 정확한 키·현행본 지정 방식은 물리 설계에서 결정 |
| 계정 재연결 | `(owner_id, provider, external_account_id)`로 같은 계정을 식별. 이메일 표시 문자열만으로 판단하지 않음. 재연결 시 계정 ID를 유지하고 연결 세대 증가. 여러 계정 지원은 후속 범위이며 첫 버전의 활성 연결은 이용자당 하나 |
| 중복 메일·감지 | `(mail_account_id, provider_message_id)` 및 `(mail_message_id, item_no)` 유일. 첫 분석 성공 시 감지 항목 저장과 분석 완료를 원자적으로 처리하고 재조회 시 재생성하지 않음. 승인/무시한 항목의 재분석·재생성은 첫 버전에서 제외하는 설계안 |
| 감지 반영 | 처리 상태, 실제 변경 대상의 revision, 같은 지원·소유권을 검사. 대상 변경과 승인한 값·반영 전후 값·감지 반영 완료를 동일 트랜잭션으로 저장 |
| 승인 재전송 | 동일 감지·동일 승인 내용의 재전송은 저장된 결과 반환. 승인 대상이나 수정 값이 달라졌거나 이미 무시된 항목은 충돌 처리. 생성한 일정/할 일 ID를 기록하여 다시 만들지 않음 |
| 동시 수정 | 지원 정보 버전만 검사하지 않음. 실제 변경하는 전형·일정·할 일·초안에도 revision 검사를 적용. 오래된 메일과 현재 상태를 비교해 보여 주며 자동으로 최신 값 덮어쓰기 금지 |
| 자동 수집 | 계정별 중복 실행 방지. 작업이 잡은 연결 세대와 현재 연결 상태를 저장 직전 재검사. 해제·재연결 전 작업은 새 연결의 진행 위치·감지 결과를 저장하지 못함 |
| 마감일 | 날짜 지정/상시/미확인 구분. 시각 미상과 정확한 시각을 구별. D-day와 강조색은 계산하며 별도 저장하지 않음 |
| 상태 | 제출 사실·전형 결과·전체 결과·할 일 완료를 분리. 메일 없음/일정 경과는 결과 변경 근거가 아님 |

메일 수집 진행 위치와 화면의 최근 성공 시각은 다른 값이다. 작업 시작 시 조회 상한을 정하고 메일 ID 목록과 처리 상태를 먼저 지속 저장한다. 페이지 수집이 끝나지 않았다면 진행 위치를 완료 시각으로 건너뛰지 않는다. 수집된 메일의 개별 분석 실패는 재시도할 수 있어야 한다. 정확한 페이지 재개·제공자 진행 정보·중첩 조회 방식은 Gmail 어댑터 계약과 실제 연동에서 검증한다. 최초 30일과 실행 주기는 아직 제품 정책으로 확정하지 않았다.

감지 후보 값과 승인 후 적용 값은 구분한다. 예를 들어 감지한 면접 시간을 사용자가 수정했으면 실제 승인한 시간을 저장한다. 대상 ID는 해당 전형·일정·할 일 FK로 연결하고, 변경 전후 값·생성 입력 스냅샷은 당시 사실을 보존하는 용도다. 스냅샷의 구조화 저장이 필요하면 JSON 등의 형식을 비교하되, 소유권·대상 관계·반복 문항을 스냅샷 하나로 대체하지 않는다.

승인 재전송 처리 순서: 먼저 감지 기록의 소유권과 저장된 처리 상태·승인 내용을 검사한다. 기록이 유지된 동일 승인 재전송이면 당시 저장한 결과를 반환한다. 이후 일정 등이 수정됐다는 이유로 이미 성공한 요청을 새 충돌로 바꾸지 않는다. 아직 처리 전인 요청에만 현재 대상의 존재·부모·revision 검사를 적용하여 새 변경을 수행한다. 저장 결과 반환이 삭제된 대상의 복원이나 현재 상태 재변경을 뜻하지 않는다.

메시지 ID 중복 방지는 같은 메일의 재처리에 대한 규칙이다. 서로 다른 메일이 같은 면접을 재안내하는 경우까지 같은 사건으로 판정하지는 않는다. 그런 경우에는 기존 일정 후보와 새 내용을 비교해 사용자가 추가/변경을 선택하는 안을 제안한다. 내용이 비슷하다는 이유로 다른 메일을 삭제하거나 자동 병합하지 않는다. 서로 다른 감지의 동일 업무 사건 판정 기준은 상세 API·분석 계약에서 정한다.

## 5. 삭제·보존 정책

사용자 확정: 기본 이력서·자기소개서 삭제는 재사용 목록에서 제거하되 지원별 실제 제출 서류를 유지한다. 지원 건 삭제는 복구할 수 있도록 휴지통으로 이동하며, 영구 삭제 시 연결된 문항·작성본·제출 서류·일정·할 일을 삭제한다. 휴지통 여부는 준비 중/지원 완료 같은 제출 상태와 별도 속성이다.

사용자 확정: Gmail 연결 해제는 자동 확인 중단과 연결 자격 증명 제거이며 기존 지원 정보·제출 서류는 유지한다.

구현안: 휴지통의 지원 건은 일반 목록·일정·새 감지 연결/승인 대상에서 제외하고 복원 시 기존 제출 상태를 유지한다. 영구 삭제는 지원에 종속된 참조를 정리하되, 다른 지원에서도 쓰는 기본 문서·파일을 함께 삭제하지 않는다. 물리 파일은 모든 참조 해제를 확인한 뒤 정리한다. 파일 저장소 정리는 DB 트랜잭션과 구분하여 실패 시 재시도한다.

영구 삭제한 지원을 메일 재수집으로 복원하거나 자동 재연결하지 않는다. 감지의 대상 FK 정리와 재처리 방지 최소 기록의 처리, 원문·캡처 보존 기간, 휴지통 자동 비우기 여부는 상세 계약에서 정한다. 전체 FK에 일괄 CASCADE를 적용하지 않는다. 현재 단계에서는 어떤 실제 데이터도 삭제하지 않았다. 이번 F02 수정·휴지통·복구는 기존 `trashed_at`으로 행을 유지한 채 일반 목록에서 제외하고 복구하며, 영구 삭제·자동 비우기는 포함하지 않는다. 상세는 14절과 [지원 내용 수정·휴지통·복구 계약](application-management-contract.md)을 따른다. 전형 행은 지원 휴지통 이동 시 유지하고, 휴지통 지원의 전형 API는 404이며 복구하면 같은 전형이 다시 보인다. 전형 제거는 물리 삭제가 아니라 숨김이다. 상세는 15절과 [전형 단계·결과 직접 기록 계약](application-progress-contract.md)을 따른다. 일정·할 일 행도 지원 휴지통 이동 시 유지하고, 휴지통 지원의 일정·할 일 API는 404이며 복구하면 같은 ID로 다시 보인다. 일정·할 일 제거는 물리 삭제가 아니라 숨김이다. 연결된 전형이 숨겨져도 일정 행은 유지한다. 상세는 16절과 [일정·할 일 직접 관리 계약](schedules-tasks-contract.md)을 따른다.

## 6. 작업 연결과 검증 범위

| 기존 ID | 관련 데이터 | 이후 검증할 것 |
|---|---|---|
| F01/F06 | 지원·공고 정보 | 추출 확인 후 저장·재조회, URL 중복 별도 지원 허용 |
| F07 | 문항·기본 문서 버전·선택 관계·답변 버전·추출 작업 | 재사용, 중간 저장, 생성 실패 후 기존 답변 유지, 늦은 응답 덮어쓰기 방지. 로컬 문서 추출의 V14 물리 구현은 17절이며 적용·실행 검증을 통과했다. 캡처 OCR의 V15 확장은 18절이며 독립 스키마 보존/제약은 확인했고 백엔드 전체 검증은 남아 있다 |
| F08 | 실제 제출 서류·불변 버전 | 기본 파일 교체/목록 삭제 후에도 제출한 정확한 내용 열람 |
| F02 | 전형·일정·할 일 | 소유권, 시간/결과 구분, 수정 충돌·삭제 정책. 전형·전체 결과의 V12 물리 구현은 15절이며 실행 검증을 통과했다. 일정·할 일의 V13 물리 구현은 16절이며 스키마를 적용하고 실행 검증했다. 상세 검증 결과는 인수인계를 따른다 |
| F03/F04 | 계정·수집 실행·메시지·감지 | 자동 수집, 재연결·중복·부분 실패, 승인 중복 방지와 원자적 반영 |
| F05 | 전체 흐름 | 실제 UI·API·DB·파일·Gmail 경로 통합 확인 |

재검토 시 아래 실패 사례의 문서상 처리 경로를 확인했다. 실제 실행 테스트 결과는 아니다.

| 가정한 상황 | 보완안에서 유지해야 하는 결과 |
|---|---|
| 생성 후 기본 파일·문항 수정 | 과거 입력 파일·문항 스냅샷은 그대로, 현재 선택만 변경 |
| 직접 답변 편집 중 재생성 응답 도착 | 기존 편집본 보존, 새 후보는 별도 버전 |
| 파일 저장 성공 후 DB 확정 실패 | 미완료 참조를 사용 가능으로 표시하지 않음. 미참조 파일 정리 가능 |
| 메일 수집 중 새 메일 도착·다음 페이지 실패 | 완료 시각으로 진행 위치를 건너뛰지 않음. 다음 수집/재시도 대상으로 남김 |
| 분석 완료 저장 직후 작업 재시작 | 저장된 메시지·감지 재사용, 감지 항목 추가 생성 없음 |
| 승인 응답 유실 후 동일 요청 재전송 | 실제 생성된 일정/할 일 ID를 포함한 기존 결과 반환 |
| 사용자가 일정을 직접 수정한 뒤 다른 탭에서 승인 | 변경 대상 revision 충돌로 최신 내용 재검토 |
| Gmail 해제 후 재연결 중 이전 작업 완료 | 이전 연결 세대의 저장 거부, 새 진행 위치 유지 |

데이터 모델 검증은 요구 흐름과 관계·선택성·제약 후보의 문서 대조다. 후속 F00에서 실제 PostgreSQL 연결과 `public` 업무 테이블 0개를 확인했다. 현재 `JobApplication`·`Deadline` 도메인과 상태/시간 경계 단위 테스트 11건은 구현했지만 업무 JPA Entity·테이블·마이그레이션은 없다. 새 후보는 기존 데이터를 대체하거나 이전하지 않는다. 업무 DDL·DB 제약·파일 저장·메일 연동과 Mermaid 렌더링 검증은 미실행이다. 표의 저장/조회 검증은 계획이며 기능 완료가 아니다.

## 7. 2026-12-19 재검토 결과

아래는 이전 초안에서 발견한 설계 누락과 보완이다. ‘높음’은 잘못 구현하면 데이터 유실·누락·중복이 가능한 항목이며 실제 장애가 발생했다는 뜻은 아니다. 문서 보완은 설계 제안 단계의 해결이며 실행 검증 완료를 의미하지 않는다.

| ID / 우선도 | 이전 초안의 문제와 영향 | 보완 위치·남은 일 |
|---|---|---|
| R01 / 높음 | 생성 당시 입력 FK와 문항 고정 방식 미비. 기본 파일·문항 수정 후 과거 초안/확정본의 근거가 바뀔 수 있음 | 1~4절: `LETTER_INPUT`, 공고/문항 스냅샷, 작성 revision과 문서 버전 구분. 상세 컬럼·제약 검증 필요 |
| R02 / 높음 | 최근 성공 시각만으로 수집 재개를 설명해 작업 중 도착·부분 실패 메일 누락 가능 | 4절과 아키텍처: 조회 상한·열거 진행·개별 재시도 분리. 실제 제공자 연동 검증 필요 |
| R03 / 높음 | 메시지 유일성만으로 감지·승인 중복과 변경 값 보존을 보장하지 못함 | 4절: 감지 항목 유일성, 분석 완료 원자성, 승인 값/반영 대상 기록, 동일 요청 재전송 규칙 |
| R04 / 높음 | 지원 건 버전만 확인하면 전형·일정 직접 수정과 경합을 놓침 | 4절: 실제 변경 대상 revision·동일 부모 검사. DB 충돌/롤백 검증 필요 |
| R05 / 높음 | 파일 상태와 해제 중 실행 경계 없음. 실패 파일 참조·늦은 작업 저장 가능 | 파일 상태·연결 세대 추가, 아키텍처의 외부 호출/DB 경계 보완 |
| R06 / 중간 | 문항 캡처와 실제 최종 파일이 기본 문서 중심 ERD에 연결되지 않음 | `FILE_ASSET`·`QUESTION_CAPTURE`, 기본 목록과 별도 최종 파일 수용을 명시. 보존 기간은 미정 |
| R07 / 중간 | 헥사고날 방향만 있고 상세 아키텍처·트랜잭션/작업 재개 설계는 없었음 | [아키텍처 초안](architecture.md) 추가. 소스·배포·프레임워크 적용 검증 전 |
| R08 / 중간 | 인수인계에 ERD가 없다는 오래된 현재 상태가 남고, 서비스 흐름에 버튼 중심 API 후보가 남음 | 인수인계의 현재 상태·다음 작업 갱신, 자동 수집의 입력 주체와 API 후보 구분 |

미확정으로 남긴 정책: 원문·캡처·파일 보존 기간, 자기소개서 확정 후 정정 이력의 노출 범위, 지원 사이트·파일 형식, 분석 방법, 수집 주기·최초 범위, 인증·실행/배포 환경. 기본 문서 목록 삭제·지원 휴지통/영구 삭제·Gmail 해제는 후속 사용자 승인으로 5절에 확정했다. 보존 기간까지 승인된 것으로 확대하지 않는다.

후속 대조 보완: 제출 당시 공고 스냅샷을 추가 제안하고, 승인 완료 기록 확인을 현재 대상 revision 검사보다 먼저 수행하도록 명시했다. 서비스 흐름의 날짜만/정확한 시각 마감 설명도 정합성을 맞췄다. 이는 문서 수준 보완이며 실행 테스트 결과가 아니다.

## 8. 계정·지원 등록의 실제 물리 구현 (2026-12-20)

전체 목표 ERD 중 `OWNER`는 `app_user`, `APPLICATION`의 현재 공고/제출 관리값은 `job_application`으로 구현했다. 사용자와 외부 로그인 식별자는 의미·수명이 달라 `external_identity`로 분리했다. 이메일 변경으로 소유자가 달라지지 않으며 Gmail 연결을 로그인 계정과 혼동하지 않는다. 기존 업무 테이블은 없었으므로 중복 저장소를 새로 만든 변경은 아니다. 문서 테이블은 이후 절에서 구현했다. 전형은 V12·15절의 `application_stage`로 구현하고 실행 검증했다. 일정·할 일은 V13·16절의 `application_schedule`/`review_task`로 구체화하며 스키마를 적용하고 실행 검증했다. 메일 테이블은 후속이다. 제출 당시 공고 보존은 아래9절의 V4로 구현했다.

```mermaid
erDiagram
    app_user ||--o{ external_identity : identified_by
    app_user ||--o{ job_application : owns
```

| 실제 테이블 | 키·제약·역할 |
|---|---|
| `app_user` | UUID PK, 생성 시각. 서비스 내부 소유자 |
| `external_identity` | `(provider, subject)` PK, `user_id` FK. 현재 Google만 허용, subject 비어 있으면 거부. 이메일/토큰 저장 안 함 |
| `job_application` | 서버 UUID PK, `owner_id` FK, `(owner_id, request_id)` 유일. 회사/모집명 필수 및 길이 제한, 마감 값 조합 CHECK, 준비 중/제출 상태와 지원일 조합 CHECK, revision 0 이상, nullable `trashed_at`. URL 유일성 없음. 수정·휴지통·복구는 14절에서 이 컬럼을 재사용한다. 전체 결과 `overall_status`/`overall_revision`/`overall_updated_at`은 V12·15절에서 확장한다 |

- `V1`은 계정/외부 식별자, `V2`는 지원 건과 소유자별 목록 인덱스, `V3`는 불변 등록 fingerprint를 추가한다. [마이그레이션](../backend/src/main/resources/db/migration/V1__create_user_identity.sql)과 `applications/adapter/persistence/ApplicationEntity.java`가 실제 타입/매핑 기준이다. Flyway가 적용하고 Hibernate는 `ddl-auto=validate`로 대조한다. 기존 적용본을 수정하지 않는다.
- 등록 fingerprint는 길이를 구분한 UTF-8 정규화 입력의 표준 SHA-256 결과다. 다른 내용에 같은 요청 키가 재사용되는지 비교하기 위한 메타데이터이며 사용자 원문을 대체하는 저장소가 아니다. 이후 현재 공고 값이 바뀌어도 원래 등록 요청 비교 기준은 바뀌지 않는다. V3 이전 개발 행은 원본 입력을 복원할 수 없어 NULL을 유지하고 해당 키의 자동 재시도는409로 거부한다. 새 등록은 항상 값을 기록한다.
- 정확한 마감 시각은 UTC·마이크로초로 정규화해 PostgreSQL 시각 정밀도와 요청 비교를 일치시킨다. 원래 입력 offset은 보존하지 않으며 화면 날짜 계산은 Asia/Seoul을 사용한다. 날짜만 있는 값에는 임의 시간을 추가하지 않는다.
- 계정 연결은 READ COMMITTED의 별도 트랜잭션에서 후보 사용자 생성/외부 식별자 유일 삽입을 수행한다. 경합에서 진 후보만 삭제하고 승자를 새 statement로 읽어 고아 사용자를 남기지 않는다. 등록 경합은 별도 삽입 트랜잭션과 DB 유일키로 제어하고 실패한 트랜잭션 밖에서 성공 건을 재조회한다.
- 일반 목록/상세는 소유자와 `trashed_at IS NULL`을 함께 검사한다. revision0·PREPARING으로 생성하며 실제 제출 API는 아래9절에 구현했다. 현재 공고 수정과 휴지통 이동/복구는 기존 `revision`/`trashed_at`을 재사용하며 상세는 14절을 따른다. 백엔드·프론트를 구현·통합하고 실행 검증했다. 실제 로그인 브라우저 조작은 미검증이다. 계정과 지원의 FK 삭제는 기본 RESTRICT이며 영구 삭제 UI/수명 정책은 이번 범위 밖이다.
- 실제 PostgreSQL에서 V1~V3 적용 성공과 업무 테이블3개를 확인했다. 계정/등록 동시성·재시도·소유권·휴지통 조회 제외를 검증했으며 테스트가 만든 기본 DB 행은 각 테스트가 정리했다. 이는 문서/메일/전형 전체 스키마 검증을 뜻하지 않는다.

## 9. 실제 제출 확인과 당시 공고 보존 (F02)

최초 제출 확인 시 회사·모집명·주소·업무·요건을 `job_application`의 `submitted_*`5개 컬럼에 고정한다. 지원과1:1이며 같은 원자적 상태 전환에 속하므로 별도 테이블을 만들지 않았다. 이는 실제 제출한 이력서·자기소개서 파일 보관과 다른 데이터다.

- `V4__retain_submitted_posting.sql`은 기존 V1~V3를 수정하지 않고 nullable 컬럼과 일관성 CHECK를 추가한다. 이전 개발 행의 제출 당시 내용을 현재 공고로 추정해 채우지 않으며, snapshot이 없는 기존 SUBMITTED 행은 NULL로 유지한다.
- 준비 중 행은 snapshot이 모두NULL이어야 한다. 새 최초 확인은 SUBMITTED·지원일·snapshot을 같은 트랜잭션으로 기록한다. 같은 날짜 재시도는 이 값을 다시 생성하지 않고, 다른 날짜는 별도 정정 없이 거부한다.
- 기존 revision 컬럼에 JPA `@Version`을 적용했다. 신규 엔티티는 nullable `Long` version으로 persist를 구별하고 DB 삽입 후0이 된다. 실제 첫 제출 전환만1회 증가하며 CAS 실패는 실패한 트랜잭션 밖에서 재조회한다. 같은 날짜의 동시 확인은 같은 결과, 다른 날짜의 동시 확인은 하나만 성공한다.
- 지원일은 필수 날짜이며 Asia/Seoul의 오늘 이후는 거부한다. 소유자·휴지통 조건과 예상 revision을 검사한다. 파일 보관 유무로 실제 제출 사실 기록을 막지 않는다.
- 목록은 nullable `submittedOn`만 추가하고 당시 본문은 상세의 nullable `submittedPosting`으로 반환한다. 실제 제출 서류 연결은 이후 구현했다. 현재 공고 수정은 `submitted_*` 스냅샷을 다시 쓰지 않으며, 제출일 정정은 후속이다. 휴지통 이동/복구도 제출 상태·제출일·당시 공고를 유지한다.

JPA 신규 판정 근거: [Spring Data JPA entity persistence](https://docs.spring.io/spring-data/jpa/reference/jpa/entity-persistence.html). 실제 동작은 PostgreSQL과 HTTP 테스트로 함께 검증한다.

## 10. 파일·문서 버전·실제 제출 참조 (F07/F08)

PDF·DOCX 최대10MiB, 기본 문서 숨김 후 과거 제출본 보존을 사용자가 확정했다. 목표 ERD의 `FILE_ASSET`·`DOCUMENT`·`DOCUMENT_VERSION`·`SUBMITTED_DOCUMENT`를 V5/V6로 구체화했다. 상세 입력·재전송·충돌 규칙은 [파일·문서 계약](document-contract.md)을 따른다. 문항 캡처·AI 생성 버전·자동 삭제/백업은 별도 후속이다.

```mermaid
erDiagram
    app_user ||--o{ file_asset : owns
    app_user ||--o{ document : owns
    document ||--|{ document_version : versions
    file_asset ||--o{ document_version : stores_bytes
    job_application ||--o{ submitted_document : records
    document_version o|--o{ submitted_document : file_source
```

V6 당시 제출본은 문서 버전만 참조했다. V11 이후 제출본은 파일 버전 또는 확정 자기소개서 중 정확히 하나를 참조하며, 상세는 13절에 둔다.

| 실제 테이블 | 별도 저장 이유·키·수명 |
|---|---|
| `file_asset` | 실제 바이너리의 소유권·업로드 상태·저장 키·검증 정보. `(owner_id,request_id)` 유일. READY 이후 불변, 원문은 비공개 로컬 볼륨 |
| `document` | 재사용 목록의 종류·표시명·숨김·revision. `(owner_id,request_id)` 유일. 파일 교체로 문서 정체성이 바뀌지 않음 |
| `document_version` | 문서1:N의 불변 버전과 실제 파일 FK. `(document_id,version_no)` 및 `(document_id,request_id)` 유일. 기존 버전을 덮어쓰지 않음. V14는 추출 출처용 `(id,document_id,owner_id,file_asset_id)` 유일키를 추가하며 상세는 17절 |
| `submitted_document` | 지원과 실제 제출 출처의 관계·종류·등록 시각. `(application_id,kind)` 및 `(owner_id,request_id)` 유일. V6는 특정 문서 버전을 고정했고, V11은 파일 버전 또는 확정 자기소개서 중 하나를 고정한다. 원본 교체/숨김 후에도 동일 출처를 참조 |

기존 지원 행의 현재 속성이 아니라 반복 파일·독립 업로드 수명·불변 이력·지원과 버전의 관계이므로 지원 테이블 컬럼이나 JSON에 합치지 않았다. 직접 올린 제출 전용 파일도 같은 파일/버전 구조를 사용하며 `document.in_library=false`로 기본 목록과 구별한다. 별도 화면용 저장소를 만들지 않는다.

소유권은 파일/문서/버전/지원의 복합 FK로 일치시키고, 참조 중 물리 삭제는 기본 RESTRICT다. READY 검사는 애플리케이션 포트에서 수행한다. DB/파일시스템은 분산 트랜잭션이 아니므로 UPLOADING 예약→파일 검증/원자 이동→READY 게시와 일반 실패 보상으로 처리한다. 강제 종료 후 오래된 UPLOADING/미참조 파일 정리는 후속 운영 작업이며 자동 정리가 구현된 것으로 간주하지 않는다.

## 11. 문항 준비·캡처의 실제 물리 구현 (F07, 2026-12-21)

[문항 준비 계약](preparation-contract.md)에 현재 입력/상태/재시도·충돌 규칙을 연결했다. 목표 ERD의 QUESTION_CAPTURE/QUESTION을 V7으로 구현하고, 공유 FILE_ASSET의 이미지 형식 범위는 V8로 확장한다. PDF/DOCX 기본 문서와 PNG/JPEG 문항 캡처는 각각 유스케이스에서 형식을 제한한다. 사용자가 PNG/JPG·이미지당10MB를 확정했다.

| 실제 변경 | 이유와 제약 |
|---|---|
| `job_application.preparation_revision` | 준비 전체 변경의 독립 충돌 검사. 지원 제출 JPA revision·상태·공고 스냅샷과 다른 변경 수명 |
| `question_capture` | 지원/파일의 반복 관계, 순서와 업로드 요청·숨김 시각. 지원/owner·파일/owner 복합 FK, 지원별 request/file/position 유일. 숨겨도 원본 참조 유지 |
| `question` | 현재 문항 문구·순서·제한 값/단위·공백 정책·개별 확인. 안정적 UUID, 같은 지원 ID만 수정/복원, 활성 순서 부분 유일 인덱스, 빠진 문항은 숨김 |

새 UI별 저장소를 만들지 않고 기존 파일·지원 테이블을 재사용했다. 문항은 반복되는 업무 데이터이므로 지원 JSON/고정 문항 컬럼에 합치지 않았다. 별도 준비 상태 테이블 대신 기존 지원 행의 준비 revision과 행 잠금으로 문항/캡처를 원자 저장한다. 전체 문항 교체는 이전 활성 행 숨김 후 같은 ID를 갱신하므로 순서 교환 시 유일성 충돌과 ID 재발급을 피한다.

문항 내용/제한이 현재와 동일한 PUT은 읽기 재시도로 현재 결과를 반환한다. 이후 다른 편집이 있으면 오래된 입력은409로 거부한다. 캡처 요청 키는 지원별로 파일과 함께 비교하고, 숨김 후 재시도로 복원하지 않는다. SUBMITTED에서는 실제 변경을 거부하고 같은 내용/이미 처리된 작업 재시도만 허용한다. 캡처 OCR 작업은 18절의 V15로 같은 `content_extraction`을 확장한다. 기본 문서 선택과 직접 작성 초안의 물리 구현은 12절에 구분한다.

## 12. 기본 문서 선택·직접 작성 초안의 실제 물리 구현 (F07, 2026-12-21)

[문서 선택·초안 계약](letter-draft-contract.md)에 현재 선택과 초안 생성·중간 저장 규칙을 연결했다. 목표 ERD의 `PREPARATION_SOURCE`는 V9 `preparation_source`, `LETTER_VERSION`/`LETTER_INPUT`/`LETTER_ANSWER`는 V10 `letter_version`/`letter_input`/`letter_answer`로 구체화했다. 기존 지원·문서 버전·문항을 재사용하며 화면용 별도 저장소나 파일 사본을 만들지 않는다.

```mermaid
erDiagram
    job_application ||--o{ preparation_source : selects
    document_version ||--o{ preparation_source : current_choice
    job_application ||--o{ letter_version : drafts
    letter_version ||--o{ letter_input : fixes_inputs
    document_version ||--o{ letter_input : frozen_version
    letter_version ||--o{ letter_answer : contains
    question ||--o{ letter_answer : snapshot_of
```

| 실제 테이블 | 별도 저장 이유·키·수명 |
|---|---|
| `preparation_source` | 지원의 현재 역할별 선택. PK `(application_id, kind)`, 역할은 `RESUME`/`COVER_LETTER`. 지원/소유자, 문서/소유자/종류, 버전/문서/소유자 복합 FK |
| `letter_version` | 지원별 독립 초안. 서버 UUID, `(application_id, request_id)` 유일. V10은 `origin=MANUAL`, `status=DRAFT`만 허용했다. 생성 당시 공고5개 필드와 준비 revision·초안 revision을 보관. 확정 상태와 부모 초안은 V11·13절에서 확장한다 |
| `letter_input` | 초안 생성 당시 고정 입력. PK `(letter_version_id, kind)`. 정확한 문서 버전과 당시 표시명을 보관하며 이후 현재 선택 변경과 분리 |
| `letter_answer` | 초안별 문항 스냅샷과 현재 답변. PK `(letter_version_id, question_id)`, 초안 안 순서 유일. 문항/지원/소유자 복합 FK로 같은 지원 문항만 연결. 답변 최대20000자, 생성 시 빈 문자열 |

현재 선택인 `PREPARATION_SOURCE`와 생성 당시 입력인 `LETTER_INPUT`은 수명이 다르다. 현재 선택만 참조하면 나중에 선택을 바꾸거나 기본 문서를 교체·숨길 때 과거 초안의 근거가 달라지므로, 초안 생성 시 정확한 `DOCUMENT_VERSION`을 `letter_input`에 고정한다. 문항도 현재 `question` 행을 계속 읽지 않고 당시 문구·순서·제한을 `letter_answer`에 복사한다. 현재 문항을 숨겨도 초안 FK는 유지한다. 답변은 반복 값이므로 초안 JSON이나 고정 개수 컬럼에 합치지 않았다.

선택 변경은 기존 `job_application.preparation_revision`과 지원 행 잠금으로 원자 저장한다. 초안 답변 편집은 초안 자체 revision으로 검사하며 지원 제출 revision·준비 revision과 수명을 나눈다. 참조 중 물리 삭제 API는 이번에 추가하지 않았고 FK는 기본 RESTRICT다. AI 생성 버전은 후속이다. 확정본과 제출 서류의 자기소개서 연결은 13절의 V11로 확장한다. 이 절의 선택·초안 스키마 검증 결과는 인수인계에 기록한다.

## 13. 자기소개서 확정과 제출본 출처의 물리 확장 (F07/F08, 2026-12-21)

[확정·복사·제출본 연결 계약](letter-confirmation-contract.md)에 확정·fork·제출본 출처 규칙을 연결했다. V11은 기존 `letter_version`/`submitted_document`를 확장하며 새 화면 전용 테이블이나 파일 복제를 만들지 않는다. letters 확정/fork와 프론트 연결을 통합했다. 실제 PG/보안 필터 통합 테스트와 V10→V11 기존 데이터 보존·제약 검증을 통과했다.

```mermaid
erDiagram
    job_application ||--o{ letter_version : drafts
    letter_version o|--o{ letter_version : parent_of_fork
    job_application ||--o{ submitted_document : records
    document_version o|--o{ submitted_document : file_source
    letter_version o|--o{ submitted_document : confirmed_text
```

| 실제 변경 | 이유와 제약 |
|---|---|
| `letter_version.status` | `DRAFT`/`CONFIRMED`. 확정본의 답변·문항·입력은 불변 |
| `letter_version.confirmed_at` | DRAFT는 NULL, CONFIRMED는 시각. 상태와 시각 CHECK로 조합을 고정 |
| `letter_version.parent_letter_id` | fork 원본. 같은 지원/소유자 복합 FK, 자기 자신 참조 금지. 일반 초안은 NULL |
| `submitted_document.document_id`/`document_version_id` | 파일 출처일 때만 필수. 확정본 출처에서는 NULL |
| `submitted_document.letter_version_id` | 같은 지원/소유자 복합 FK. 확정본 출처일 때만 사용하며 `kind=COVER_LETTER` |

제출본은 파일 버전(`document_id`와 `document_version_id` 모두 있음, `letter_version_id` NULL) 또는 확정 자기소개서(`letter_version_id`만 있음, 문서 컬럼 NULL, `kind=COVER_LETTER`) 중 정확히 하나를 CHECK로 강제한다. 기존 파일 행은 그대로 유효하다. 확정 여부는 애플리케이션 트랜잭션에서 확인하고, 확정 후 변경 API는 허용하지 않는다. 확정은 답변 저장과 상태 고정을 한 트랜잭션으로 처리하고, fork는 원본의 고정 입력·문항·답변을 새 DRAFT로 복사한다. 제출본 연결은 지원 상태를 바꾸지 않는다. 참조 중 물리 삭제 API는 추가하지 않았고 FK는 기본 RESTRICT다.

## 14. 지원 내용 수정·휴지통·복구의 물리 재사용 (F02, 2026-12-21)

[지원 내용 수정·휴지통·복구 계약](application-management-contract.md)에 현재 공고 수정과 휴지통 이동/목록/복구 규칙을 연결했다. V2부터 있는 `job_application.revision`과 `trashed_at`을 재사용하며 새 테이블·컬럼·인덱스·마이그레이션은 추가하지 않는다. 백엔드·프론트를 구현·통합하고 실행 검증했다. 실제 로그인 브라우저 조작은 미검증이다.

| 기존 컬럼 | 이번 사용 |
|---|---|
| `revision` | 수정·휴지통·복구의 충돌 검사. 실제 변경 시 1회 증가. 준비 revision·초안 revision과 수명을 나눈다 |
| `trashed_at` | NULL이면 활성, 값이 있으면 휴지통. 행과 자식 참조는 유지한다 |
| 현재 공고·메모 컬럼 | 수정 시 현재 관리값만 교체. 회사/모집명 필수, 나머지 텍스트/URL은 NULL로 지울 수 있다 |
| `submitted_*`·제출 상태·지원일 | 수정·휴지통·복구에서 유지. 제출일/상태 정정은 이번 범위 밖 |
| `request_id`·등록 fingerprint·`created_at` | 수정 후에도 원래 등록 입력 비교 기준으로 유지 |

수정은 현재 공고·메모와 `revision`/`updated_at`만 바꾸고, 준비 revision·문서/문항/초안/확정본 입력·제출본 참조·파일 바이트는 그대로 둔다. 휴지통 이동은 행을 삭제하지 않고 `trashed_at`/`updated_at`/`revision`만 갱신한다. 복구는 `trashed_at`을 NULL로 되돌리고 기존 제출 상태와 참조를 유지한다. 휴지통 목록은 소유자의 `trashed_at IS NOT NULL`만 요약 projection한다. 일반 목록/상세/자식 API는 계속 `trashed_at IS NULL`을 검사한다. 영구 삭제·휴지통 자동 비우기·공유 파일 연쇄 삭제는 추가하지 않으며 FK는 기본 RESTRICT를 유지한다.

## 15. 전형 단계와 전체 결과의 물리 구현 (F02, 2026-12-21)

[전형 단계·결과 직접 기록 계약](application-progress-contract.md)에 제출 상태·개별 전형 결과·전체 최종 상태의 독립 규칙을 연결했다. V12는 기존 `job_application`을 확장하고 신규 `application_stage`를 추가한다. 기존 V1~V11 마이그레이션과 지원·서류·초안 데이터는 유지한다. 백엔드·프론트 통합 검증과 독립 스키마의 V12 기본값·FK/CHECK·기존 V11 보존 검증을 통과했다.

```mermaid
erDiagram
    job_application ||--o{ application_stage : includes
```

| 실제 변경 | 이유와 제약 |
|---|---|
| `job_application.overall_status` | `IN_PROGRESS`/`FINAL_PASSED`/`FINAL_FAILED`/`WITHDRAWN`. 기본값 `IN_PROGRESS`. 제출 상태·전형 결과와 독립. 기존 행의 실제 결과를 추정해 채우지 않음 |
| `job_application.overall_revision` | 전체 상태 변경의 독립 충돌 검사. 기본값 0, 0 이상 CHECK. 지원 제출 revision·준비 revision과 수명을 나눔 |
| `job_application.overall_updated_at` | 전체 상태를 실제로 바꾼 시각. 최초·미변경은 NULL |
| `application_stage` | 지원별 반복 전형. UUID PK, `(application_id, owner_id)` 복합 FK. 같은 면접 단계도 별도 ID. 향후 일정·메일 참조를 위해 독립 행으로 둠 |

개별 전형은 반복·독립 ID·개별 revision과 향후 일정·메일 참조가 필요하므로 `job_application`의 고정 개수 컬럼이나 JSON에 합치지 않았다. 전체 결과는 지원 1:1 관리값이므로 기존 지원 행을 확장한다. 화면·API 추가만으로 테이블을 늘린 변경이 아니다.

`application_stage`는 `kind` `RECEIPT`/`DOCUMENT`/`TEST`/`INTERVIEW`/`OTHER`, `title` 길이 1 이상 VARCHAR(200), `result` `UNKNOWN`/`PASSED`/`FAILED`, 양의 `position`, `revision` 0 이상, `request_id`, 불변 `creation_fingerprint`(소문자 hex 64자), `created_at`/`updated_at`/`hidden_at`을 둔다. `(application_id, request_id)`와 `(application_id, position)`은 숨김 포함 유일이고, `(id, application_id, owner_id)`도 유일이다. 활성 목록은 `hidden_at IS NULL`인 행을 `position`/`id` 순으로 조회하는 부분 인덱스를 사용한다. 같은 단계 반복은 허용하며 종류 유일성은 두지 않는다. 참조 중 물리 삭제 API는 추가하지 않았고 FK는 기본 RESTRICT다.

전체 상태 PUT은 `overall_revision`/`overall_updated_at`만, 전형 수정은 해당 전형의 `kind`/`title`/`result`/`revision`/`updated_at`만, 숨김은 `hidden_at`/`updated_at`/`revision`만 갱신한다. 지원 제출 revision·준비 revision·제출 상태·당시 공고·서류·초안·확정본은 유지한다. 숨긴 전형의 같은 등록 키 재시도는 현재 숨김 결과를 반환할 뿐 행을 다시 살리지 않는다. 휴지통 지원의 전형 행은 유지하고 일반 전형 API는 404다.

## 16. 일정과 확인할 일의 물리 구현 (F02, 2026-12-21)

[일정·할 일 직접 관리 계약](schedules-tasks-contract.md)에 면접·시험 일정과 확인할 일의 직접 관리 규칙을 연결했다. V13은 개념 `SCHEDULE`/`REVIEW_TASK`를 신규 `application_schedule`/`review_task`로 두는 계약이다. 기존 V1~V12 마이그레이션과 지원·전형·서류·초안 데이터는 유지한다. 기존 지원·`application_stage`를 재사용한다. V13 스키마를 적용하고 실행 검증했다. 상세 검증 결과는 인수인계를 따른다. 실제 로그인 브라우저 조작은 미검증이다.

```mermaid
erDiagram
    job_application ||--o{ application_schedule : schedules
    application_stage o|--o{ application_schedule : contextualizes
    job_application ||--o{ review_task : requires
```

| 실제 테이블 | 별도 저장 이유·키·수명 |
|---|---|
| `application_schedule` | 지원별 반복 일정. UUID PK, `(application_id, owner_id)` 복합 FK. 선택적 `stage_id`는 `(stage_id, application_id, owner_id)` 복합 FK로 같은 지원·소유자 전형만 연결. 독립 ID·상태·revision |
| `review_task` | 지원별 반복 확인할 일. UUID PK, `(application_id, owner_id)` 복합 FK. 전형 FK 없음. 독립 ID·상태·revision. 실제 전형/전체 결과와 구분 |

일정과 할 일은 각각 독립적으로 반복되고, 각자 식별·상태·revision·완료 조건을 가지므로 `job_application`/`application_stage`의 단일 컬럼이나 JSON에 합치지 않는다. 한 전형에 여러 일정이 있을 수 있고 전형 미지정 일정도 허용한다. 할 일은 일정·전형 결과와 다른 완료 조건을 가진다. 화면·API 추가만으로 테이블을 늘리는 변경이 아니다.

두 테이블은 UUID PK, `application_id`/`owner_id` NOT NULL 복합 FK→`job_application(id, owner_id)`, `request_id` UUID NOT NULL, `creation_fingerprint` VARCHAR(64) 소문자 hex, `title` VARCHAR(200) NOT NULL 길이>0, `notes` VARCHAR(4000) NOT NULL DEFAULT '', 허용 목록 `status` CHECK, `revision` BIGINT>=0 default 0, nullable `completed_at`, NOT NULL `created_at`/`updated_at`, nullable `hidden_at`을 둔다. `UNIQUE(application_id, request_id)`, `UNIQUE(id, application_id, owner_id)`다. 완료 상태와 `completed_at` null 여부 CHECK를 둔다.

`application_schedule`은 추가로 nullable `stage_id` UUID 복합 FK→`application_stage(id, application_id, owner_id)`, `starts_at` TIMESTAMPTZ NOT NULL CHECK UTC 연도 1~9999, `time_zone` VARCHAR(32) CHECK=`Asia/Seoul`, `location`/`join_url`/`materials` VARCHAR(2000) NOT NULL DEFAULT ''를 둔다. `review_task`는 추가로 `link_url` VARCHAR(2000) NOT NULL DEFAULT ''를 둔다. FK는 기본 RESTRICT다. 활성 일정 인덱스는 `(owner_id, starts_at, id) WHERE hidden_at IS NULL AND status='PLANNED'`, 지원별 일정은 `(application_id, starts_at, id) WHERE hidden_at IS NULL`이다. 할 일 지원별 인덱스는 `(application_id, created_at, id) WHERE hidden_at IS NULL`이다.

일정 `stage_id`는 null 또는 같은 지원·소유자의 활성 전형이다. 기존 연결 전형이 숨겨져도 일정 행은 유지하고, 수정에서 동일 `stage_id` 유지·연결 해제는 가능하며 새 연결/변경 대상만 활성 검사한다. 할 일은 전형 FK 없이 지원에 종속된다. 일정 변경은 해당 일정 revision만, 할 일 변경은 해당 할 일 revision만 갱신한다. 부모 지원 `revision`/`updated_at`, `preparation_revision`, `overall_revision`/`updated_at`, 전형 revision, 제출 공고·서류·확정본은 유지한다. 숨김은 `hidden_at`/`updated_at`/`revision`만 갱신한다. 휴지통 지원의 일정·할 일 행은 유지하고 일반 API는 404이며, 복구하면 같은 ID로 다시 보인다. 같은 등록 키 재시도는 현재 숨김 결과를 반환할 뿐 행을 다시 살리지 않는다. 참조 중 물리 삭제 API는 추가하지 않는다. 메일·알림·달력·반복 일정·영구 삭제는 후속이다.

## 17. 로컬 문서 텍스트 추출의 물리 구현 (F07/F08, 2026-12-21)

[로컬 문서 추출 구현 계약](local-document-extraction-contract.md)에 정확한 문서 버전의 로컬 텍스트 추출·작업 상태·검토 규칙을 연결했다. 설계 배경은 [통합 설계](content-extraction-plan.md)에 둔다. V14는 기존 `document_version`에 `(id, document_id, owner_id, file_asset_id)` 유일키 `document_version_exact_file_identity`를 추가하고, 신규 `content_extraction`을 둔다. 기존 V1~V13 마이그레이션과 지원·서류·초안·일정 데이터는 유지한다. 화면용 별도 저장소나 파일 사본을 만들지 않는다. V14 코드는 있으며, 적용·제약·기존 행 보존의 실행 검증을 통과했다.

```mermaid
erDiagram
    app_user ||--o{ content_extraction : owns
    document_version ||--o{ content_extraction : exact_source
    file_asset ||--o{ content_extraction : snapshot_file
    content_extraction o|--o{ content_extraction : retry_of
```

| 실제 테이블 | 별도 저장 이유·키·수명 |
|---|---|
| `document_version` | 기존 불변 버전. V14는 추출이 가리키는 정확한 `(id, document_id, owner_id, file_asset_id)`를 유일키로 고정한다. 버전 행·파일 바이트는 추출로 바꾸지 않음 |
| `content_extraction` | 소유자별 추출 작업과 불변 결과. 파일 READY와 추출 성공은 별개 수명. V14는 `kind=DOCUMENT_TEXT`와 필수 문서 버전만 허용했고, 캡처 출처는 18절 V15에서 확장한다 |

V14의 `content_extraction`은 UUID PK, `owner_id`, `kind` CHECK=`DOCUMENT_TEXT`, 정확한 출처 복합 FK `(document_version_id, document_id, owner_id, file_asset_id)`→`document_version`, 예약 당시 `version_no`·파일 표시명/형식/크기/생성 시각 스냅샷, `request_id`, 소문자 hex `creation_fingerprint`, nullable `retry_of`, `status` `QUEUED`/`RUNNING`/`SUCCEEDED`/`FAILED`, `engine`, `pipeline_version` CHECK=`doc-text-v1`을 둔다. 성공 결과는 `extracted_text` TEXT, `char_count` 1~100000, PDF만 `page_count` 1~100, `completeness` CHECK=`UNVERIFIED`, `warnings` TEXT JSON 문자열이다. 실패는 `failure_code`만 두고 결과 본문을 남기지 않는다. 검토는 `reviewed`/`revision`/`reviewed_at`이며 초기 revision 0, 검토 완료 시에만 +1이다. claim은 `claim_token`/`claim_generation`/`attempt_count`/`lease_until`이다. `UNIQUE(owner_id, kind, request_id)`, `UNIQUE(id, owner_id, document_version_id)`, `retry_of`는 같은 소유자·정확한 버전의 복합 FK다. 같은 소유자·버전의 `QUEUED`/`RUNNING`은 부분 유일 인덱스 1개다. 목록은 `(owner_id, document_version_id, created_at DESC, id)`를 사용한다. 현재 스키마의 캡처 출처·종류별 재시도는 18절 V15를 따른다.

작업은 `QUEUED`→`RUNNING`→`SUCCEEDED`/`FAILED`다. 성공 후 결과 텍스트·경고·글자 수/쪽수는 불변 스냅샷이다. 완료 게시는 같은 claim token·세대·`RUNNING`·유효 lease에서만 CAS한다. 만료 실행의 늦은 결과는 게시하지 않는다. 재시작 회복은 같은 작업 최대 3회 claim이며, 그 이상은 `FAILED`/`WORKER_INTERRUPTED`다. 검토 metadata는 결과 텍스트와 독립이며, 성공 작업만 검토할 수 있다. 숨긴 기본 문서·제출 전용 문서의 정확한 과거 버전도 소유자 조회로 허용하고, 타인 작업/버전은 숨긴다. 추출·검토는 부모 문서 revision, 초안/확정본, 원본 파일, 지원/준비 revision, 제출 참조를 바꾸지 않는다. V14 당시에는 문서 출처만 두었고, 캡처 OCR 출처는 18절의 V15에서 같은 테이블을 확장한다. 참조 중 물리 삭제 API는 추가하지 않았고 FK는 기본 RESTRICT다. AI·Gmail은 후속이다.

## 18. 캡처 OCR 작업의 물리 확장 (F07, 2026-12-21)

[캡처 OCR 첫 구현 계약](capture-ocr-contract.md)에 원문 스냅샷·미리보기·사용자 편집·기존 문항 저장 규칙을 연결한다. V15는 기존 `content_extraction`과 `question_capture`를 확장하며 V1~V14 파일은 수정하지 않는다. 화면용 별도 작업 테이블이나 파일 사본을 만들지 않는다. 독립 임시 스키마에서 V14 데이터를 넣은 뒤 V15를 적용해 기존 검토된 문서 텍스트 스냅샷, `(owner_id, kind, request_id)` 유일, 출처 XOR, 정확한 문서 버전 FK를 확인하고 전체 롤백했다. 최종 백엔드/HTTP 검증은 [캡처 OCR 검증 기록](capture-ocr-validation.md)을 따르며 실제 로그인 브라우저 조작은 미검증이다.

```mermaid
erDiagram
    job_application ||--o{ question_capture : receives
    file_asset ||--o{ question_capture : stores
    question_capture o|--o{ content_extraction : exact_capture_source
    document_version o|--o{ content_extraction : exact_document_source
    content_extraction o|--o{ content_extraction : retry_of
```

| 실제 변경 | 이유와 제약 |
|---|---|
| `question_capture` 유일키 | `(id, application_id, owner_id, file_asset_id)`를 추가해 캡처 작업이 가리키는 정확한 파일 식별을 고정한다. 숨김 후에도 원본 참조는 유지한다 |
| `content_extraction.kind` | `DOCUMENT_TEXT`와 `QUESTION_CAPTURE`를 허용한다. 파이프라인은 종류별로 `doc-text-v1`/`capture-ocr-v1`이다 |
| 출처 컬럼 | 문서 작업은 기존 `document_id`/`document_version_id`/`version_no`를 유지하고 `application_id`/`capture_id`는 NULL이다. 캡처 작업은 `application_id`/`capture_id`와 기존 `file_asset_id`를 두고 문서 컬럼은 NULL이다 |
| 출처 XOR | 한 행은 정확한 문서 버전 또는 같은 지원의 캡처 중 하나만 가리킨다. 문서 FK는 V14의 `(document_version_id, document_id, owner_id, file_asset_id)`를 유지한다. 캡처 FK는 `(capture_id, application_id, owner_id, file_asset_id)`→`question_capture`, 지원 FK는 `(application_id, owner_id)`→`job_application`이다 |
| 요청 유일 | V14의 `UNIQUE(owner_id, kind, request_id)`를 유지한다. 같은 소유자·종류의 같은 요청 키 재전송은 현재 작업을 반환한다 |
| 재시도 | `retry_of`는 같은 소유자·종류·정확한 출처만 가리킨다. 문서 재시도는 `(id, owner_id, kind, document_version_id)`, 캡처 재시도는 `(id, owner_id, kind, capture_id)` 유일키와 복합 FK다. 자기 자신 참조는 거부한다 |
| 미종료·목록 | 같은 소유자·문서 버전의 미종료 1개와 같은 소유자·캡처의 미종료 1개를 부분 유일 인덱스로 둔다. 캡처 목록은 `(owner_id, application_id, capture_id, created_at DESC, id)`를 사용한다 |
| 캡처 결과 | 캡처 성공은 `page_count`를 두지 않는다. 캡처 작업은 문서 검토 API를 쓰지 않으며 `reviewed=false`/`reviewed_at` NULL/`revision=0`을 유지한다 |

캡처 작업도 기존 worker1·소유자 미종료 최대 3·lease 60초·최대 3 claim을 문서 작업과 공유한다. 성공 원문은 불변 스냅샷이며 문항 행·준비 revision·초안/확정본·제출 참조를 바꾸지 않는다. 숨긴 캡처와 지원 완료 뒤에도 소유자 이력 조회는 허용하고, 휴지통 지원은 숨긴다. 2026-12-22 추가한 [판독 이력 화면](capture-history-contract.md)에서 제거한 캡처도 원본·작업·원문을 다시 조회한다. 스키마 변경 없이 같은 V15 데이터를 재사용한다. 의미에 따른 문항 후보 JSON 컬럼은 두지 않는다. AI·Gmail은 후속이다.
