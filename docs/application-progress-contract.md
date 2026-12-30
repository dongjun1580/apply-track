# 전형 단계·결과 직접 기록 (F02)

2026-12-21. 서비스 흐름의 전형/결과 구분과 목표 ERD STAGE/APPLICATION 전체 결과를 구현한다. 제출 상태, 개별 전형 결과, 전체 최종 상태는 각각 독립이다. 메일/AI 자동 추정, 일정/할 일, 전형 순서 재배치/복원 UI는 후속이다.

## 데이터와 원칙

전체 상태는 기존 job_application을 확장한다: `overall_status` IN_PROGRESS|FINAL_PASSED|FINAL_FAILED|WITHDRAWN(default IN_PROGRESS), `overall_revision` default0, `overall_updated_at` nullable. 최초 IN_PROGRESS는 최종 결과 미기록의 기본 관리값이며 기존 지원의 실제 결과를 추정해 채우지 않는다. 제출 상태/지원 revision/준비 revision/당시 공고/서류/초안/확정본은 변경하지 않는다.

개별 전형은 반복/독립 ID/개별 revision과 향후 일정·메일 참조가 필요하므로 신규 application_stage 테이블을 쓴다. job_application에 고정 개수 컬럼/JSON으로 합치지 않는다. UUID PK, application_id/owner_id 복합 FK, kind RECEIPT|DOCUMENT|TEST|INTERVIEW|OTHER, title(Java.strip 후1~200자), result UNKNOWN|PASSED|FAILED, position 양의 INTEGER, revision0, request_id, 불변 creation_fingerprint, created_at/updated_at/hidden_at을 둔다. 같은 단계 반복을 허용한다. `(application_id,request_id)`와 `(application_id,position)` 유일, `(id,application_id,owner_id)` 유일. 활성 position 순서 조회 인덱스. 기존 데이터 보존하며 V12는 루트 담당이다.

등록/수정/숨김/전체 상태 변경은 지원 행 잠금→필요 시 전형 행 잠금 순서로 직렬화한다. 지원은 로그인 소유자·휴지통 아님을 먼저 확인한다. 실제 새 변경은 SUBMITTED에서만 허용하며 준비 중이면409 APPLICATION_NOT_SUBMITTED. GET은 준비 중도 가능하다. 이미 처리한 무해한 재시도는 현재 상태/오래된 revision보다 먼저 판정한다. 지원 완료 여부나 다른 전형/전체 결과를 자동 변경하지 않는다. 최종 결과에서 IN_PROGRESS로 명시적 정정 가능, 전형 결과도 양방향 수정 가능하다.

## API

2026-12-28 브라우저 추가 검증: `node scripts/check-progress-browser.mjs`14조건 PASS/FAIL0/종료0. 합성 API에서 준비 중 읽기 전용/제출 후 등록·개별/전체 결과 독립,빈 제목·400/재시도,다른 영역 미저장 입력 보존,숨김 취소/확인·복원 조회·잘못된 URL 차단을 확인했다. 실제 Google/DB 영속·전체 시연 검증을 대체하지 않는다. [시연 범위](demo-validation.md) 참조.

기존 로그인/서버 CurrentUser·쓰기 Origin/CSRF, 요청/응답 JSON1MiB, 새 의존성 없음.

- GET `/api/applications/{id}/progress` →200 `ProgressView={applicationId,companyName,postingTitle,submissionStatus,overallStatus,revision,updatedAt}`. revision은 overall_revision, updatedAt은 null 또는 전체 상태 변경 시각.
- 전형 조회·저장 응답의 회사명과 공고 제목은 제출 당시 정보를 우선한다. 준비 중이거나 제출 당시 기록이 없는 지원에는 현재 값을 쓴다. 두 필드는 읽기 전용이며 메일 연결 요청은 지원 ID와 메일 ID만 사용한다.
- PUT 같은 경로 `{revision,overallStatus}` →200 ProgressView. 정확한 revision에서 실제 변경 시 overall_revision+1/overall_updated_at만 갱신. 같은 전체 상태는 stale revision에도 그대로 반환.
- GET `/api/applications/{id}/stages?page=0&size=20` →200 `Page<StageView>`(기존 items/page/size/totalElements/totalPages). 소유한 같은 지원의 hiddenAt=null만 position ASC/id ASC, DB count/page. page0~2147483647/size1~100 ASCII숫자, 허용 키 page/size 각1개, 빈/중복/알 수 없는 키400 INVALID_STAGE.
- POST `/api/applications/{id}/stages` `{requestId,kind,title,result}` →201 StageView. 현재 숨김 포함 최대 position+1로 끝에 추가한다. 같은 키·같은 최초 정규화 입력이면 현재 StageView를 반환한다(나중에 수정/숨긴 경우도 현재 결과이며 다시 살리지 않음). 같은 키에 다른 최초 입력409 REQUEST_CONFLICT. creation_fingerprint는 기존 등록 지문과 같은 표준 SHA-256/길이 구분 UTF-8 방식으로 최초 kind/title/result 비교에만 사용한다. position 오버플로는 INVALID_STAGE로 처리하고 부분 행을 남기지 않는다.
- PUT `/api/applications/{id}/stages/{stageId}` `{revision,kind,title,result}` →200 StageView. 활성 같은 지원/소유자 전형만. 정규화 내용이 같으면 stale revision에도 변경 없이 반환, 실제 변경은 정확한 전형 revision에서 kind/title/result·revision+1/updatedAt만 갱신. position/최초 요청 지문은 유지.
- DELETE 같은 경로 `?revision=N` →204 숨김. 쿼리는 revision 하나만, ASCII0~Long.MAX_VALUE. 실제 변경은 정확한 전형 revision에서 hidden_at/updated_at/revision+1만 갱신. 이미 숨김이면 유효한 stale revision에도204. 물리 삭제·재등록 키 재사용에 의한 복원은 없다. CSRF는 실제 UI와 같은 헤더를 사용한다.

`StageView={id,applicationId,kind,title,result,position,revision,hiddenAt,createdAt,updatedAt}`. position1이상, revision0이상. hiddenAt은 null 또는 숨김 시각이다. 잘못된 값/누락/음수 revision400 INVALID_PROGRESS 또는 INVALID_STAGE. 타인/휴지통 지원404 APPLICATION_NOT_FOUND, 타인/다른 지원/없는/숨긴 수정 대상404 STAGE_NOT_FOUND.409 REVISION_CONFLICT/REQUEST_CONFLICT/APPLICATION_NOT_SUBMITTED. stage/result 문자열은 정확한 대문자 허용 목록만 받는다.

## 화면/BFF

활성 지원 상세에 ‘전형·결과 관리’ 링크, `/applications/{id}/progress`에 전체 상태와 전형 등록/목록/수정/제거를 제공한다. PREPARING은 조회와 지원 완료 기록 안내만, SUBMITTED는 직접 기록 가능. 단계별 결과와 전체 최종 결과를 각각 저장하고 ‘서류 합격이 최종 합격은 아님’을 설명한다. 시간 경과/전형 삭제/다른 결과로 최종 상태를 자동 변경하지 않는다.

전형 등록 요청 ID는 내용·지원 범위별 명령에 유지해 응답 유실 시 중복 생성을 막는다. 같은 요청의 현재 전형이 수정됐어도 정상 응답으로 받고, 이미 숨김이면 ‘이미 제거된 전형’으로 안내하며 부활로 표시하지 않는다. 제목/종류/결과를 사용자가 바꾸거나 명령이 확정 실패/성공한 뒤에만 새 등록 키를 만든다. 목록은 페이지 URL 보존, 등록/삭제 성공 후 재조회, 조회 실패를0건으로 표시하지 않는다.

저장 실패/409에서는 입력/기준 revision 유지, 명시적 최신값 재조회 전 미저장 입력 폐기 확인. 재조회 실패 시 입력 보존. 지원/페이지 전환 시 이전 요청을 abort/세대로 무시하고 pending 상태 초기화. 저장 중 재조회·이동 명령의 상태 경합을 막는다. 제거는 명시적 확인 후 수행한다. 기존 지원 상세/수정/제출/서류/목록/휴지통 기능 유지. BFF는 UUID·메서드·쿼리를 엄격히 검증하고 지정 progress/stages 경로만1MiB 한도로 중계한다. TypeScript ES2017 설정은 유지하며 필요 시 BigInt 생성자 사용, 숫자 JSON은 safe integer 검증. 기존 Java.strip과 동일한 제목 정규화 도구 재사용.

## 분담·검증

Cursor API: 새 progress 모듈과 관련 테스트만. Cursor Grok UI: frontend 관련 화면/헬퍼/BFF/테스트. Cursor 문서: README/API/데이터 모델/개발/대응표 초안. 루트: 공통 계약/V12·diff 검토·결합/마이그레이션·HTTP 검증·인수인계/Git. 제출/준비/자기소개서 기존 모듈을 리팩터링하지 않는다.

실제 PG에서 개별/전체 revision 분리, 같은 면접 반복, 요청 키/동시성/타인·다른 지원·휴지통·입력 오류·숨김/재시도·DB 페이지를 확인한다. 기존 V11 지원/서류/초안 보존 후 V12 기본값·FK/CHECK를 독립 스키마에서 검증한다. 결합 테스트는 실제 제출/확정본 보존·전체 결과와 전형 결과 독립·공고 수정/휴지통/복구 이후 전형 유지·부모 revision 불변을 확인한다. 실제 Google/브라우저/Gmail/AI 연동은 별도 미검증 범위다.
