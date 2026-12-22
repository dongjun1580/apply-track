# 문항 캡처 판독 설계 (F07)

최신 구현 기준은 [캡처 OCR 첫 구현 계약](capture-ocr-contract.md), [데이터 모델 18절](data-model.md#18-캡처-ocr-작업의-물리-확장-f07-2026-12-21), [OCR 엔진 런타임](ocr-engine-runtime.md)이다. 첫 구현 범위는 불변 OCR 원문 스냅샷→미리보기 조각→사용자 편집 글→로컬 새 문항(미확인·제한 null/`UNKNOWN`)→기존 PUT이다. 아래 의미 후보 JSON·후보 ID 단계는 구현하지 않았다. 숨긴 캡처와 지원 완료의 결과 이력은 API로 읽을 수 있으나, [판독 이력 화면](capture-history-contract.md)에서 제거한 캡처 기록도 다시 찾을 수 있다. 최종 백엔드/HTTP 검증은 [검증 기록](capture-ocr-validation.md)을 따르며 실제 로그인 브라우저 조작은 미검증이고 전체 MVP 완료가 아니다. AI·Gmail은 후속이다.

통합 검토 후 공통 상태·API·한도·소유권의 기준은 [통합 설계](content-extraction-plan.md)다. 아래 API/필드 대안은 세부 검토 자료이며 물리 DDL이나 구현 계약의 완료가 아니다.

상태: **HISTORICAL DESIGN**. 2026-12-21. 이 문서 본문은 구현 전 검토안이다. 현재 동작과 검증 범위는 위 최신 구현 계약을 따른다. 기존 테스트 건수를 이 설계의 검증으로 쓰지 않는다.

범위: 이미 보관한 PNG/JPEG 문항 캡처에서 문항 후보를 만들고, 사용자가 검토·수정한 뒤 기존 문항 저장으로 이어가는 흐름만 다룬다. 기본 문서 PDF/DOCX 내용 추출, AI 자기소개서 생성, 공급자·키·비용 결정은 포함하지 않는다. 공통 `content_extraction` 작업 개념과 DDL은 루트가 PDF/DOCX 설계와 맞춰 확정한다. 지금은 마이그레이션을 추가하지 않는다.

기준 계약: [문항 준비](preparation-contract.md), [파일·문서](document-contract.md), [초안](letter-draft-contract.md), [확정](letter-confirmation-contract.md), [아키텍처](architecture.md) 외부 호출·트랜잭션 경계.

## 1. 유지하는 기존 흐름

- 캡처는 PNG·JPG/JPEG, 파일당 최대 10MiB. 업로드 시 시그니처·종료 표식, 가로/세로 각 30000픽셀, 총 40000000화소, 실제 디코딩을 검사한다. 원본 바이트는 유지한다. 지원당 활성 캡처 최대 20개.
- 문항은 최대 30개, 문구 1~5000자. `limitValue`는 null 또는 1~100000, `limitUnit`은 `CHARACTERS`/`BYTES`/`UNKNOWN`, `spacePolicy`는 `INCLUDED`/`EXCLUDED`/`UNKNOWN`. 값이 null이면 단위는 `UNKNOWN`.
- 준비 쓰기는 독립 `preparation_revision`과 지원 행 잠금을 사용한다. 지원 제출 revision·상태·당시 공고는 준비 편집으로 바꾸지 않는다.
- 문항 저장은 기존 `PUT /api/applications/{id}/preparation/questions` 전체 목록 한 트랜잭션이다. 같은 정규화 내용의 재전송은 상태·revision 검사보다 먼저 현재 결과를 반환한다. 내용이 다르면 준비 중과 정확한 revision이 필요하고, 충돌 시 자동 병합하지 않는다.
- 초안 생성은 활성 문항 1~30개가 모두 `confirmed=true`일 때만 가능하다. 판독 성공만으로 문항을 확인 처리하지 않는다.
- 현재 `PreparationView.automaticExtractionAvailable`는 `false`다. 화면은 자동 판독이 준비되지 않았음을 표시하고 직접 입력을 유지한다.

## 2. 현재 단계 권고

공급자와 API 키는 정해지지 않았다. 루트가 의존성·실행 환경을 확인하기 전에는 어댑터를 연결하지 않는다.

- 외부 AI/OCR 선택, 비용, 비공개 파일의 외부 전송은 이후 사용자 구체 승인이 필요하다.
- 로컬 Tesseract는 새 바이너리·언어 데이터·실행 환경이 필요하며 현재 설치되어 있지 않다. 설치 전에 기존 규칙대로 확인한다.
- 판독기가 구성되지 않은 동안 기존 소유 작업의 동일 요청 재전송/조회는 저장된 결과를 반환한다. 새 판독 요청만 외부 호출과 작업 예약 전에 **503 `EXTRACTION_UNAVAILABLE`** 을 반환한다. `automaticExtractionAvailable=false`를 유지한다.
- 읽힌 문항, 빈 성공 결과, 가짜 원문, 진행률을 꾸미지 않는다. 직접 입력·기존 캡처 보관은 그대로 사용할 수 있다.

## 3. 처리 단계

픽셀과 저장된 문항을 한 단계로 합치지 않는다.

1. **픽셀**: 소유한 READY PNG/JPEG 원본. 업로드 검사를 통과한 파일만 입력으로 쓴다. 판독 직전에 크기·화소 한도를 다시 확인한다.
2. **원문 OCR 텍스트**: 판독기가 반환한 정규화 전/후 텍스트 스냅샷. 문항 구조가 아니다.
3. **구조화 문항 후보**: `prompt`, `limitValue`, `limitUnit`, `spacePolicy`. 후보는 검토용이며 `confirmed=false`.
4. **사용자 편집·검토**: 화면 로컬 초안에서 문구·제한·공백 기준을 고치고 확인 체크는 사용자가 직접 한다.
5. **기존 문항 저장**: 현재 `preparation_revision`으로 `PUT .../questions`. 새 적용 API는 두지 않는다.

제한·단위·바이트·공백 규칙을 불확실하면 추정하지 않는다. 이미지에 숫자가 보여도 단위가 분명하지 않으면 `limitValue=null`, `limitUnit=UNKNOWN`. 공백 포함/제외가 분명하지 않으면 `spacePolicy=UNKNOWN`. 후보의 `confirmed`는 항상 `false`로 시작한다. 사용자가 문항 내용·제한을 바꾸면 기존 화면 규칙대로 확인 체크를 해제한다.

판독 성공은 문항 확인이 아니다. 초안 생성·확정·제출본 연결은 기존처럼 확인된 문항과 사용자 저장 이후에만 진행한다.

## 4. 공통 작업 모델

PDF/DOCX 내용 추출과 같은 `content_extraction` 작업 개념을 쓴다. 화면 전용 작업 테이블을 따로 두지 않는다. 물리 테이블·컬럼·인덱스는 루트가 이후 DDL로 정한다.

| 항목 | 1차 제안 |
|---|---|
| 종류 | `QUESTION_CAPTURE` (문서 추출과 종류만 구분) |
| 출처 | 캡처 ID 1개. 예약 시 같은 지원·소유자·READY 파일·checksum을 고정 |
| 요청 | `(owner_id, kind, request_id)` 유일. 같은 키·같은 캡처는 저장된 작업을 반환 |
| 상태 | `QUEUED` → `RUNNING` → `SUCCEEDED` 또는 `FAILED`. 종료 상태의 출력은 불변 |
| 재시도 | 실패한 작업을 덮어쓰지 않는다. 사용자가 새 `requestId`로 새 작업을 만들고 `retryOf`로 이전 작업을 연결 |
| 실행 | claim lease + fencing token. 만료·재시작 후 이전 실행의 늦은 완료는 저장하지 않음 |
| 경계 | 예약·claim·완료 저장은 짧은 DB 트랜잭션. 파일 읽기·OCR·외부 호출은 트랜잭션 밖 |

예약 시 고정할 값: `ownerId`, `applicationId`, `captureId`, `fileId`, 파일 checksum/크기/형식, 예약 당시 `preparation_revision`.
1차는 **작업당 캡처 1개**를 권고한다. 여러 캡처를 한 작업에 넣으면 순서·부분 실패·숨김·재시도 집합을 함께 고정해야 해서 초기 복잡도가 커진다. 여러 캡처 결과는 화면에서 작업을 골라 초안에 명시적으로 합친다. 자동 중복 제거는 하지 않는다.

준비 기준 revision은 작업 이력·화면 안내용으로만 고정한다. 작업 완료가 현재 문항을 바꾸지 않으므로, 완료 저장에 현재 revision 일치를 요구하지 않는다. 초안 반영과 `PUT`은 적용 시점의 현재 revision을 사용한다.

원문·후보의 정규화 JSON은 작업에 붙은 **불변·버전 있는 파서 출력 스냅샷**으로 충분하다. 예: `parserId`, `parserVersion`, `rawText`, `candidates[]`. 정규 문항은 계속 `question` 행과 기존 초안 FK다. 문항 행에 캡처/작업 FK를 추가하는 출처 매핑은 1차에 필요하지 않다. 후보는 사용자가 고친 뒤 저장되고, 초안은 이미 당시 문항 스냅샷을 복사한다. 출처는 작업 조회로 확인한다. 이후 “이 문항이 어느 캡처에서 왔는지”를 초안·제출 이력에 남겨야 할 때만 매핑을 다시 검토한다.

## 5. 후보 식별과 화면 반영

- `candidateId`는 작업 안에서 안정적이다. 같은 작업 재조회는 같은 후보 ID를 반환한다. 후보 ID는 문항 UUID가 아니다.
- 사용자가 “초안에 반영”을 누르면 화면이 그 제안 명령마다 문항 UUID를 **한 번만** 만든다. 같은 반영의 저장 재시도는 그 UUID를 유지해 `PUT` 재전송이 문항을 중복 생성하지 않게 한다.
- 반영은 로컬 문항 초안에만 적용한다. 서버 `question` 행, 준비 revision, 기존 초안, 확정본, 제출 이력은 그대로다.
- 저장은 기존 전체 목록 `PUT`이다. 최대 30개, 한 트랜잭션. 반영 후 목록이 30개를 넘으면 저장 전에 화면에서 막는다.
- 작성 중인 문항 초안이 있으면 늦은 판독 응답이 초안을 덮어쓰지 않는다. 사용자가 비교한 뒤에만 반영한다.
- 여러 작업 결과를 합칠 때는 사용자가 대상 후보를 고른다. 같은 문구라도 자동으로 합치거나 기존 확인 문항을 교체하지 않는다.

## 6. 덮어쓰기 금지

작업 완료는 현재 준비를 바꾸지 않는다. 아래 경우에도 문항·초안·제출 이력을 자동 변경하지 않는다.

- 이전 판독의 늦은 응답
- 캡처 숨김
- 지원 완료(`SUBMITTED`)
- 사용자의 수동 문항 편집
- 준비 revision 변경

작업 완료는 당시 후보를 이력으로 남길 수 있다. 초안 반영과 문항 저장은 활성 준비 중(`PREPARING`)이고, 저장 시 현재 `preparation_revision`이 맞을 때만 허용한다. 충돌하면 수동 편집을 유지하고 최신 값과 비교한다. 자동 병합하지 않는다.

숨긴 캡처·제출 완료·휴지통 이후에도 소유자 이력 조회는 아래 읽기 규칙을 따른다. 조회로 캡처를 복원하거나 문항을 다시 쓰지 않는다.

## 7. API 제안 (루트 통합 전)

로그인, 서버 `CurrentUser`, 쓰기 CSRF/Origin. 경로의 지원 ID와 작업·캡처의 소속을 함께 검사한다. JSON 오류는 기존 ProblemDetail `status,code,detail`.

공통 준비 경로 `/api/applications/{applicationId}/preparation`.

| 요청 | 제안 |
|---|---|
| `POST .../captures/{captureId}/extractions` | `{requestId}` → 구성됨: 새 작업202/동일 명령 재전송200 작업 요약. 미구성: 503 `EXTRACTION_UNAVAILABLE`, 작업 없음 |
| `GET /api/extractions/{jobId}` 및 `/preview` | 공통 API의 요약/성공 미리보기. 캡처 부모 지원도 함께 검사 |
| `GET .../extractions?captureId=&page=&size=` | 해당 지원 작업 요약 페이지. 원문 제외 |
| `POST .../captures/{captureId}/extractions` | `{requestId,retryOf}` → 실패 작업에 대한 새 작업. 같은 POST를 재사용 |

`ExtractionJobView` 제안:

```text
{
  id, applicationId, captureId, retryOf,
  status, parserId, parserVersion,
  preparationRevisionAtReserve,
  sourceHidden, submissionStatus,
  failureCode, createdAt, startedAt, finishedAt,
  rawText, candidates
}
```

`CandidateView={candidateId,prompt,limitValue,limitUnit,spacePolicy,confirmed:false}`.
목록 요약은 `rawText`/`candidates`를 빼 응답을 제한한다.

요청 JSON은 작게 유지한다(제안 8KiB). 상세 응답은 준비와 같이 1MiB 이하. `rawText` 상한 제안 100000자, 후보 최대 30개, 후보 문구는 저장 규칙과 같이 정규화 후 1~5000자. 한도를 넘긴 출력은 성공으로 저장하지 않고 `FAILED`/`EXTRACTION_OUTPUT_INVALID`.

`GET` 준비의 `automaticExtractionAvailable`는 판독기가 실제 구성되기 전까지 `false`. 현재 프론트 검증도 `false`만 허용하므로, 이후 `true`로 바꾸려면 화면 검증을 함께 바꾼다.

### 재시도와 숨김 출처

처리 순서: 소유자·휴지통·같은 지원 확인 → 같은 `requestId` 저장 결과 → 그다음에만 새 작업의 캡처 활성·READY·준비 중·한도 검사.

- 같은 키·같은 캡처 재전송은 캡처가 나중에 숨겨졌거나 지원이 완료되어도 **저장된 작업 결과**를 반환한다. 숨긴 캡처를 되살리거나 OCR을 다시 실행하지 않는다.
- 같은 키에 다른 캡처면 409 `REQUEST_CONFLICT`.
- 새 키로 숨긴 캡처·다른 지원 캡처·없는 캡처를 지정하면 404 `CAPTURE_NOT_FOUND`.
- 타인·휴지통·다른 지원 작업은 404. 존재 여부를 구분해 노출하지 않는다.
- `SUBMITTED`에서 새 작업·재시도는 409 `PREPARATION_CLOSED`. 기존 작업 조회는 허용한다.
- 같은 캡처에 `QUEUED`/`RUNNING` 작업이 있으면 새 시작은 409 `EXTRACTION_IN_PROGRESS`. 같은 키 재전송은 그 작업을 반환한다.

### 오류 코드 제안

| HTTP | code | 의미 |
|---|---|---|
| 400 | `INVALID_EXTRACTION` | 잘못된 UUID·본문·페이지 |
| 401 | (기존) | 미인증 |
| 403 | (기존) | CSRF/Origin |
| 404 | `APPLICATION_NOT_FOUND` / `CAPTURE_NOT_FOUND` / `EXTRACTION_NOT_FOUND` | 없거나 숨은 범위 밖. 상세를 구분하지 않음 |
| 409 | `REQUEST_CONFLICT` / `PREPARATION_CLOSED` / `EXTRACTION_IN_PROGRESS` | 키 충돌, 지원 완료, 진행 중 작업 |
| 413 | (기존) | 요청 크기 |
| 429 | `EXTRACTION_RATE_LIMITED` | 소유자 단위 시작 한도. 수치는 루트 확정 |
| 503 | `EXTRACTION_UNAVAILABLE` | 판독기 미구성 또는 일시 불가 |
| 작업 `FAILED` | `EXTRACTION_FAILED` / `EXTRACTION_OUTPUT_INVALID` / `EXTRACTION_TIMEOUT` | 작업 조회 본문의 `failureCode`. 원문·후보 없음 |

문항 저장 충돌은 기존 `REVISION_CONFLICT`/`PREPARATION_CLOSED`/`INVALID_PREPARATION`을 그대로 쓴다.

## 8. 미리보기·권한·자원·비밀

- 저장 캡처 미리보기는 공개 URL을 만들지 않는다. 소유자 인증 `GET /api/files/{fileId}` 바이트를 화면에서만 쓰고, `private, no-store`, `nosniff`를 유지한다. 현재 다운로드는 attachment이므로, 인라인 미리보기가 필요하면 루트가 헤더를 통일한다.
- 작업 응답에 저장 경로, 내부 키, 공급자 원문 오류, 다른 사용자 파일 정보를 넣지 않는다.
- 로그에 원문 OCR·문항 문구·파일 바이트를 남기지 않는다.
- 판독 입력은 서버가 연 READY 파일만 사용한다. 클라이언트가 준 경로·URL로 파일을 열지 않는다.
- 외부 전송이 승인되기 전에는 파일 바이트를 프로세스 밖으로 보내지 않는다.
- 시작 한도 제안: 소유자당 동시 `RUNNING` 1, 지원당 미종료 작업 2, 시간당 시작 상한은 루트 확정. 픽셀·바이트 한도는 기존 업로드 검사를 재사용한다.
- BFF는 새 경로를 허용 목록에 넣고 Origin/CSRF·JSON 크기·시간 제한을 기존 준비 경로와 맞춘다. 파일 바이트를 JSON/base64로 중계하지 않는다.

헥사고날: 웹은 입력 포트, 작업 저장은 출력 포트, OCR은 별도 출력 포트. 도메인·애플리케이션에 HTTP·JPA·OCR SDK를 두지 않는다. 파일 바이트는 기존 READY 조회 후 저장 포트로 읽는다.

## 9. 화면 제안

`/applications/{id}/preparation`에서 캡처별로 판독을 요청한다. 미구성이면 기존처럼 직접 입력을 안내하고 503을 준비 중 실패로 표시한다. 성공 작업은 원문과 후보를 보여 주고, 사용자가 고른 후보만 로컬 초안에 넣는다. 확인 체크는 비운 채로 둔다. 저장 실패·409는 초안과 기준 revision을 유지하고, 최신 조회 전에 폐기 확인을 받는다. 지원·화면 전환 시 이전 조회를 무효화한다. 제출 완료 화면은 이력 조회만 한다.

## 10. 수용 기준 행렬

아래는 구현 후 확인할 조건이다. 현재 실행 결과가 아니다.

| ID | 조건 | 기대 |
|---|---|---|
| A1 | 판독기 미구성에서 새 시작/새 재시도 | 503 `EXTRACTION_UNAVAILABLE`, 작업 행 없음, `automaticExtractionAvailable=false`, 가짜 후보 없음. 기존 동일 요청 재전송/조회는 현재 저장 결과 유지 |
| A2 | 미인증·CSRF 없는 쓰기 | 401/403, 작업·문항 불변 |
| A3 | 타인·휴지통·다른 지원 캡처/작업 | 404, 원문·파일 정보 없음 |
| A4 | 활성 READY PNG/JPEG 1장, 구성 후 시작 | 작업 1개, 출처 파일·checksum 고정, 문항 revision 불변 |
| A5 | 같은 `requestId` 재전송 | 같은 작업, OCR 재실행 없음 |
| A6 | 같은 키·다른 캡처 | 409 `REQUEST_CONFLICT` |
| A7 | 숨긴 캡처의 같은 키 재전송 | 저장된 작업 반환, 캡처 복원 없음 |
| A8 | 숨긴 캡처의 새 시작 | 404, 새 작업 없음 |
| A9 | 진행 중 같은 캡처 새 시작 | 409 `EXTRACTION_IN_PROGRESS` |
| A10 | 실패 후 명시적 재시도 | 새 작업, `retryOf` 연결, 이전 출력 불변 |
| A11 | lease 만료·재시작 후 이전 실행 완료 | fencing으로 무시, 현재 작업만 완료 가능 |
| A12 | OCR 중 DB 잠금 | 외부 호출 동안 지원 행 잠금 없음 |
| A13 | 제한·단위·공백이 불명확한 후보 | `null`/`UNKNOWN`, `confirmed=false` |
| A14 | 성공 작업 조회 | 문항·초안·확정본·제출본·준비 revision 불변 |
| A15 | 늦은 성공 응답 + 작성 중 초안 | 로컬 초안 유지, 자동 반영 없음 |
| A16 | 캡처 숨김 또는 지원 완료 후 작업 완료 | 후보 이력 저장 가능, 현재 문항 불변, 저장/새 시작 거부 |
| A17 | 후보 반영 후 저장 | 기존 `PUT .../questions`, 현재 revision, 전체 목록 한 트랜잭션 |
| A18 | 같은 반영 UUID로 저장 재시도 | 문항 중복 없음. 내용 동일하면 기존 재전송 규칙 |
| A19 | 저장 중 다른 문항 편집 | 409, 수동 편집 유지, 자동 병합 없음 |
| A20 | 확인되지 않은 후보만 있는 상태 | 초안 생성 409 `QUESTIONS_NOT_CONFIRMED` |
| A21 | 여러 캡처 결과 | 사용자가 고른 뒤에만 초안 병합, 자동 중복 제거 없음 |
| A22 | 출력 한도 초과·시간 초과 | 작업 `FAILED`, 후보를 성공처럼 반환하지 않음 |
| A23 | 미리보기/다운로드 | 소유자만, 공개 URL 없음 |
| A24 | 시작 한도 초과 | 429, 기존 작업·문항 불변 |

공급자 연결 후 실제 이미지 판독 정확도는 별도 검증이다. 미구성 503과 합성 어댑터 시험은 실제 OCR 성공이 아니다.

## 11. 구현 분담 (공급자 대기)

루트가 공통 작업 계약·DDL·오류 코드를 PDF/DOCX 추출과 맞춘 뒤에 나눈다. 지금은 구현하지 않는다.

| 담당 | 범위 | 선행 |
|---|---|---|
| 루트 | 공통 작업 개념·DDL·한도·`automaticExtractionAvailable` 전환 조건 | 이 설계와 문서 추출 설계 통합 |
| 판독 어댑터 | 출력 포트, 미구성 503, 이후 승인된 OCR만 | 공급자/로컬 바이너리 결정. 그 전엔 미구성 구현만 가능 |
| 판독 API | 작업 예약·조회·재시도·소유권·lease | 루트 DDL |
| 화면/BFF | 요청·상태·미리보기·후보 검토·로컬 반영·기존 저장 | API 계약. 미구성 UX는 API와 병행 가능 |

어댑터의 실제 OCR, API의 작업 저장, 화면의 후보 검토는 계약이 고정되면 병렬로 나눌 수 있다. 공급자 미정이면 어댑터는 미구성 포트까지, API/UI는 그 포트에 맞춰 진행할 수 있다. 실제 판독 연결과 브라우저 검증은 그 다음이다.

## 12. 이번 설계에서 하지 않은 것

코드·스키마·의존성·환경 설치·공급자 호출·테스트 실행·기존 계약 문서 수정은 하지 않았다. 문항 자동 확인, 초안 자동 생성, 캡처 공개 미리보기 URL, 다중 캡처 일괄 작업, 문항-캡처 출처 FK는 1차 범위에 넣지 않았다.
