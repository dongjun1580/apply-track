# 문서 내용 추출 설계 (F07/F08)

통합 검토 후 공통 상태·API·한도·소유권의 기준은 [통합 설계](content-extraction-plan.md)다. 아래 세부 구현안은 검토 자료이며 물리 DDL/벤치마크 통과를 뜻하지 않는다.

작성: 2026-12-21. **아래는 최초 설계 검토 기록이다. 후속 로컬 추출 첫 단위는 구현·검증했으며 실제 기준은 [구현 계약](local-document-extraction-contract.md)과 최신 인수인계다.** 이 문서는 구현·마이그레이션·의존성 설치·실행 검증 결과가 아니다. 공통 계약 확정, 라이브러리 버전 확인, 사용자 승인, 인수인계 갱신은 루트가 맡는다. 정확한 DDL은 루트가 정하며 지금은 마이그레이션을 추가하지 않는다.

기준: [파일·문서 계약](document-contract.md), [문항 준비 계약](preparation-contract.md), [문서 선택·초안 계약](letter-draft-contract.md), [확정·제출본 계약](letter-confirmation-contract.md), [아키텍처](architecture.md), [데이터 모델](data-model.md). 기존 업로드 정책(PDF/DOCX, 파일당 10MiB, READY 불변)은 바꾸지 않는다.

## 1. 범위

이번 설계는 이미 보관한 **소유 문서 버전의 PDF/DOCX**에서 평문을 추출해 사용자가 미리보고 검토하는 흐름만 다룬다.

| 포함 | 제외 |
|---|---|
| 정확한 `documentVersionId`와 그 버전의 READY 파일 | 최신 버전 자동 선택, 파일만으로 추출 |
| 텍스트 PDF, DOCX 문단·표의 기본 순서 | 스캔/OCR, 레이아웃·이미지 재현, 고급 편집기(B01) |
| 작업 예약·상태·미리보기·명시적 재시도·사용자 검토 | AI 생성, 캡처 자동 채움, 문항/초안/제출본 변경 |
| 기존 PostgreSQL + 기존 백엔드 안의 제한된 워커 | 외부 API, Redis, 새 서비스, 새 실행 환경 |
| 로컬 파서 어댑터 제안(PDFBox/POI) | 설치 전 버전 추정, 바이너리 배포 |

문항 캡처 OCR은 후속이다. 작업·결과 저장은 나중에 캡처와 공유할 수 있게 설계만 열어 두고, 이번 API는 문서 버전만 받는다.

추출 성공은 파일 내용 해석 결과일 뿐이며, 문항·지원 데이터·제출 사실·확정본을 바꾸지 않는다. 미리보기 텍스트를 AI 입력·캡처 자동 입력·부모 참조/revision 변경에 쓰지 않는다.

## 2. 기존 자원과 소유 규칙

재사용: `file_asset`(READY 불변), `document`/`document_version`, 제출 참조, 준비 선택, 초안 `letter_input`. 원본 바이트는 비공개 볼륨에 두고, 내부/API에 파일시스템 경로·`storageKey`를 노출하지 않는다.

추출 입력은 **소유자가 가진 정확한 문서 버전**이다. `DocumentStore.ownedVersion(owner, versionId)`와 같이 버전-소유 관계를 먼저 확인한 뒤에만 `FileOperations.download(ownerId, fileId)`로 READY `InputStream`을 연다. `ReadyFileQuery.requireReady`만으로 버전 관계를 대신하지 않는다.

| 대상 | 새 추출 요청 | 기존 작업 조회·미리보기 |
|---|---|---|
| 라이브러리 문서의 소유 버전, READY PDF/DOCX | 허용 | 허용 |
| 숨긴 기본 문서(`in_library=false`)의 과거 버전 | 허용. 목록에 다시 넣지 않음 | 허용. 제출 이력·기존 선택 유지 |
| 제출 전용 숨김 문서 버전 | 허용. 제출 참조·원본 파일 유지 | 허용 |
| 초안/확정본이 고정한 입력 버전 | 허용. 초안·확정본·답변 불변 | 허용 |
| 문서 버전에 연결되지 않은 READY 파일 | 거부 `DOCUMENT_VERSION_NOT_FOUND` | 해당 없음 |
| PNG/JPEG 캡처, 타인, 미존재 버전 | 거부 | 404 |
| 휴지통 지원 | 문서 버전 추출 자체는 지원 상태와 독립 | 지원 하위 화면은 기존처럼 404 |

숨김·교체·제출 이후에도 과거 버전과 제출 이력은 남는다. 추출은 그 이력을 읽기만 하고, 자기소개서·실제 파일·제출 참조를 고치지 않는다. 지원 제출 revision, 준비 revision, 초안 revision, 문서 revision은 추출로 증가하지 않는다.

같은 `(owner, scope, requestId)`의 **현재 작업 재전송**은 현재 라이브러리 표시·최신 버전 여부보다 먼저 판정한다. 소유자 확인과 작업에 고정된 출처 일치는 항상 지킨다. 다른 사용자의 키는 존재 여부를 드러내지 않고 404다.

## 3. 사용자 흐름

1. 문서 버전 화면, 준비 선택, 초안 입력, 제출 이력에서 **그 화면이 이미 가진 정확한 버전**으로 추출을 요청한다. 최신본으로 바꾸지 않는다.
2. 서버는 작업을 `QUEUED`로 저장하고 즉시 작업 ID를 반환한다. 새 요청에서 워커/엔진이 비활성이면503으로 거부하고 대기 행을 만들지 않는다. 기존 요청 재전송은 저장된 현재 작업을 반환한다.
3. 화면은 상태를 조회한다. `SUCCEEDED`이면 페이지 단위 미리보기를 연다.
4. 사용자는 원본 다운로드와 추출문을 대조한 뒤 **명시적으로 검토 완료**를 표시한다.
5. 이후 AI는 검토된 추출 ID와 그때의 정확한 출처 버전만 받는다. 최신 추출·최신 파일을 자동으로 고르지 않는다.

실패·OCR 필요·한도 초과는 이유와 재시도/원본 확인을 안내한다. 추출만으로 답변을 채우거나 지원 상태를 바꾸지 않는다.

## 4. 헥사고날 경계

패키지 후보: `docextraction`. 도메인·애플리케이션은 HTTP·JPA·PDFBox·POI·파일 경로에 의존하지 않는다.

| 계층 | 책임 |
|---|---|
| 웹 입력 어댑터 | 인증·CSRF·JSON 크기, 입력 포트 호출 |
| 워커 입력 어댑터 | 기존 백엔드 프로세스에서 대기 작업을 집어 입력 포트 호출. Repository 직접 조작 금지 |
| 유스케이스 | 소유·버전 관계, 요청 키 재전송, 작업 상태, 검토, 결과 게시 조건 |
| 출력 포트 `OwnedDocumentVersionQuery` | 소유 버전의 `documentId`/`fileId`/`kind`/`inLibrary`/`versionNo`. 기존 `ownedVersion`을 재사용하거나 얇게 감싼다 |
| 기존 `FileOperations.download` | 소유 READY 파일의 `InputStream`. 호출 전 버전 관계 필수 |
| 출력 포트 `DocumentTextExtractor` | 매체 종류 + 열린 스트림 → 추출 결과 또는 분류된 실패. 경로 없음 |
| 출력 포트 `ContentExtractionStore` | 작업 예약·claim·lease·결과 게시·조회 |
| 파서 어댑터 | PDFBox/POI만 사용. 스트림·파서 자원을 닫음 |
| 영속성 어댑터 | 작업 행·불변 결과. Entity를 포트에 노출하지 않음 |

파서는 `download`가 연 스트림과 PDF/DOCX 문서 객체를 **자신이 닫는다**. 애플리케이션은 경로를 열거나 파서에 경로를 넘기지 않는다. 표준 라이브러리와 승인된 파서만 어댑터에 둔다.

느린 파싱 동안 DB 트랜잭션·행 잠금을 유지하지 않는다. 예약은 짧은 트랜잭션, 추출은 트랜잭션 밖, 게시는 claim token이 일치할 때만 짧은 트랜잭션이다.

## 5. 파서 동작

엔진 후보: PDF는 Apache PDFBox, DOCX는 Apache POI. **설치 전 사용자 승인이 필요**하다. 최신 호환 버전은 루트가 공식 자료로 확인하며, 이 문서는 버전을 적지 않는다. 외부 변환 API·로컬 변환 바이너리·새 컨테이너는 쓰지 않는다.

### PDF (1차: 텍스트 레이어만)

- 암호화되었거나 권한 보호된 PDF는 거부한다. 비밀번호 입력·복호화·권한 우회를 시도하지 않는다. 실패 코드 `PDF_PROTECTED`.
- 페이지를 이미지로 그리지 않는다. 전체 페이지 래스터·OCR은 1차 범위 밖이다.
- 텍스트 연산에서 읽은 글만 사용한다. 페이지 순서, 페이지 안에서는 파서가 준 기본 읽기 순서를 유지한다. 다단·표 레이아웃 복원을 약속하지 않는다.
- 스캔본·텍스트0개는 `FAILED` + `OCR_REQUIRED`/`NO_EXTRACTABLE_TEXT`로 안내한다. 텍스트가 있는 혼합 문서는 판독 단계 완료 시 `SUCCEEDED`라도 OCR 미실행·누락 가능 경고와 사용자 검토 필요를 표시한다. 이미지나 글자 밀도만으로 완전성/실패를 단정하지 않는다. 한도로 중간에 끊긴 출력은 성공으로 저장하지 않는다.
- 페이지 수·글자 수 한도를 넘기면 잘라서 성공시키지 않고 `LIMIT_EXCEEDED`로 실패한다.

### DOCX

- 본문 블록을 문서에 나온 기본 순서로 읽는다. 문단은 텍스트, 표는 행·셀 순서로 이어 붙인다.
- 머리글/바닥글/각주/텍스트 상자/도형/이미지 안 글, 변경 추적 표시, 원래 레이아웃 재현은 약속하지 않는다. 이미지 OCR도 하지 않는다.
- 업로드 때와 같이 ZIP 엔트리 수·해제 크기·경로 조작을 다시 제한한다. 한도 초과는 실패이며 부분 본문을 성공으로 저장하지 않는다.
- 매크로 실행·외부 관계 대상 열기·포함 개체 실행을 하지 않는다.

추출문은 Unicode 평문이다. CRLF/CR은 LF로 맞추고, 그 밖의 공백은 파서가 준 값을 유지한다. NUL 등 저장 불가 제어문자는 제거하지 않고 실패로 돌린다. HTML로 렌더링하지 않는다.

## 6. 작업 수명

공유 방향: 기존 PostgreSQL에 작업을 내구성 있게 두고, 기존 백엔드 안의 워커가 처리한다. 기본 동시 실행 1. Redis·별도 워커 서비스는 두지 않는다. 큐에 넣기만 하고 워커가 없는 구성은 허용하지 않는다. 기동 시 워커가 실제로 도는지 확인하고, 꺼져 있으면 추출 API를 성공처럼 운영하지 않는다.

상태: `QUEUED` → `RUNNING` → `SUCCEEDED` | `FAILED`.

| 규칙 | 내용 |
|---|---|
| 예약 | 요청 시점에 `documentVersionId`와 그 버전의 `fileId`·매체·sha256을 고정한다. 이후 문서 교체·숨김이 이 고정을 바꾸지 않는다 |
| 성공 결과 | 한 번 게시되면 불변. 같은 작업의 재실행으로 덮어쓰지 않는다 |
| 명시적 재시도 | 새 `requestId`의 **새 작업**. `retryOf`로 이전 작업을 가리킨다. 이전 성공 결과를 덮어쓰지 않는다 |
| 요청 키 재전송 | 같은 소유자·scope·`requestId`·같은 정규화 입력이면 **현재 작업**을 반환한다. 현재 라이브러리/최신 버전 검사보다 앞선다 |
| 다른 입력의 같은 키 | 409 `REQUEST_CONFLICT` |
| claim | 워커는 `claimToken`과 `leaseUntil`을 기록하고 `RUNNING`으로 바꾼다 |
| 게시 울타리 | 결과 저장은 `id` + `claimToken` + `RUNNING`이 맞을 때만. 만료·재할당 뒤 이전 워커는 게시하지 못한다 |
| 재시작 복구 | lease가 지난 `RUNNING`은 같은 작업을 다시 `QUEUED`로 돌리거나, 한도를 넘기면 `FAILED`로 닫는다. 성공 결과를 가짜로 채우지 않는다 |
| 취소 | 1차에 사용자 취소 API는 두지 않는다. `Future.cancel`이 파서 스레드를 즉시 죽인다고 가정하지 않는다. 한도·타임아웃·lease로 게시를 막고, 남은 파서는 자원 정리 후 결과를 버린다 |

워커는 한 번에 파일 하나만 연다. 원문·추출문·비밀값·저장 경로를 로그에 남기지 않는다. 로그에는 작업 ID, 상태, 오류 코드, 소요 시간, 페이지/글자 수만 허용한다.

## 7. 저장 대안 (DDL은 루트 확정)

추출 결과는 원문 스냅샷이며 문항·지원의 정규 데이터가 아니다. 기존 `document_version`/`file_asset`/`question`에 본문을 넣지 않는다.

| 안 | 내용 | 판단 |
|---|---|---|
| A. 기존 테이블 확장 | `document_version`에 상태·본문 추가 | 버전 불변·제출 참조와 작업 수명이 섞인다. 비권장 |
| B. 파일 테이블 확장 | `file_asset`에 추출문 추가 | 파일은 여러 버전이 공유할 수 있고 캡처와 수명이 다르다. 비권장 |
| C. 새 `content_extraction` | 작업+불변 결과를 한 행(또는 작업/결과 분리)으로 둠 | 권장. 이후 캡처 OCR과 공유 가능 |

권장 컬럼 후보(타입·CHECK는 루트가 확정):

- `id`, `owner_id`, `request_id`, `kind` (`DOCUMENT_TEXT` 이번 범위, 이후 `QUESTION_CAPTURE`)
- 출처 XOR: `document_version_id` **또는** `question_capture_id` 중 정확히 하나. 이번 구현은 문서 버전만
- 고정 출처: `document_id`, `file_asset_id`, `source_sha256`, `media_type`, `version_no`
- `creation_fingerprint` (정규화 입력 SHA-256)
- `status`, `failure_code`, `attempt_count`
- `claim_token`, `lease_until`, `worker_id`
- `retry_of` (명시적 재시도)
- 결과: `result_schema_version`, `extracted_text` 또는 페이지/블록 JSON, `char_count`, `page_count`, `completeness`
- 검토: `reviewed_at`, `reviewed_by` (소유자와 같음). 검토는 본문을 고치지 않음
- `created_at`, `started_at`, `finished_at`

유일 후보: `(owner_id, kind, request_id)`. 성공 행의 결과 컬럼은 UPDATE로 바꾸지 않는다. 물리 삭제 API는 두지 않고 FK는 RESTRICT다. 기존 V1~V13은 수정하지 않는다.

결과 JSON 스키마 초안(`result_schema_version=1`):

```json
{
  "schemaVersion": 1,
  "mediaType": "application/pdf",
  "pageCount": 2,
  "charCount": 1200,
  "completeness": "UNVERIFIED",
  "blocks": [
    {"order": 1, "kind": "PAGE_TEXT", "page": 1, "text": "..."},
    {"order": 2, "kind": "PARAGRAPH", "text": "..."},
    {"order": 3, "kind": "TABLE", "rows": [["...", "..."]]}
  ]
}
```

`SUCCEEDED`는 제한 안에서 추출 단계가 완료됐다는 뜻이며 완전성 확인이 아니다. 기본 completeness는 UNVERIFIED, OCR 미실행·누락 가능 경고와 사용자 검토를 별도로 둔다. 한도 초과로 잘린 블록을 정상 완료로 저장하지 않는다. 미리보기 API는 이 스냅샷을 페이지로 잘라 보여 주며, 저장된 원문을 수정하지 않는다.

## 8. API 제안

로그인·서버 `CurrentUser`·쓰기 CSRF/Origin. 오류는 기존 ProblemDetail `status,code,detail`. 경로·원문·스택을 넣지 않는다. JSON 요청/응답은 **1MiB 이하**로 제안한다. 추출 요청 본문은 작다. 미리보기는 페이지로 나눠 1MiB를 지킨다. 기존 업로드·다운로드·다른 JSON 한도는 유지한다.

정규화 입력은 경로의 `documentVersionId`와 선택적 `retryOf`다. 클라이언트가 `fileId`나 최신 여부·현재 엔진 버전을 보내지 않는다.

| 요청 | 입력 | 성공 | 주요 실패 |
|---|---|---|---|
| `POST /api/document-versions/{versionId}/extractions` | `{requestId}` | 202 새 작업 또는 200 재전송의 현재 작업 `ExtractionView` | 400, 404, 409 |
| `POST /api/document-versions/{versionId}/extractions` | `{requestId, retryOf}` | 202 새 재시도 작업 | 이전 작업이 같은 버전·소유가 아니면 404/409 |
| `GET /api/extractions/{extractionId}` | | 200 `ExtractionView` (본문 없음) | 타인/미존재 404 |
| `GET /api/extractions/{extractionId}/preview?page=0&size=20` | size 1~50 | 200 블록 페이지. `SUCCEEDED`만 | 미완료 409 `EXTRACTION_NOT_READY`, 실패 작업은 상태 API로 확인 |
| `GET /api/document-versions/{versionId}/extractions?page=0&size=20` | | 200 요약 페이지, 최신 `createdAt` DESC/`id` | 404 |
| `POST /api/extractions/{extractionId}/review` | `{revision,reviewed:true}` | 200. 이미 검토면 현재 값 | 성공이 아니면 409 |

`ExtractionView={id,documentVersionId,documentId,versionNo,file:FileInfo,status,failureCode,retryOf,charCount,pageCount,reviewed,revision,createdAt,startedAt,finishedAt}`. 관리 revision은 결과 검토 확인에 사용하며 원문 결과는 불변이다.

목록은 본문을 넣지 않는다. `FileInfo`는 기존 계약과 같다. 원본 확인은 기존 `GET /api/files/{id}`다.

오류 코드 후보:

| HTTP | code | 의미 |
|---|---|---|
| 400 | `INVALID_EXTRACTION` | 키·페이지·검토 값 오류 |
| 401/403 | 기존 인증·CSRF | |
| 404 | `DOCUMENT_VERSION_NOT_FOUND` / `EXTRACTION_NOT_FOUND` | 미존재·타인·버전 없는 파일 |
| 409 | `REQUEST_CONFLICT` | 같은 키, 다른 입력 |
| 409 | `EXTRACTION_NOT_READY` | 미리보기 전에 미완료 |
| 409 | `EXTRACTION_NOT_SUCCEEDED` | 실패 작업을 검토 |
| 413 | 기존 요청 크기 | |
| 작업 `FAILED` | `PDF_PROTECTED`, `OCR_REQUIRED`, `TEXT_INCOMPLETE`, `LIMIT_EXCEEDED`, `PARSE_FAILED`, `TIMEOUT`, `UNSUPPORTED_MEDIA` | 상태 조회에 표시. 업로드 415와 구분 |

`FAILED`는 작업 결과이지 HTTP 500이 아니다. 사용자는 상태 API에서 코드를 보고 지원되는 원본을 선택하거나 명시적으로 재시도한다. 자동 재시도로 새 작업을 만들지 않는다.

같은 버전에 성공 작업이 여러 개일 수 있다. 화면 기본값은 가장 최근 작업을 보여 주되, AI·이후 단계는 사용자가 고른 **검토된 추출 ID**만 쓴다.

## 9. 한도와 자원 (벤치마크 전 제안)

아래 값은 구현 전 측정이 필요한 **제안**이다. 기존 업로드 한도(10MiB, DOCX 해제 40MiB, 엔트리 1000)는 유지하고, 추출은 같거나 더 짧게 잡는다. 백엔드 컨테이너 메모리 한도는 기존 **1536m(1.5GB)** 이다. PDF 전체 래스터는 하지 않는다.

| 항목 | 제안값 | 비고 |
|---|---|---|
| 워커 동시 실행 | 1 | 설정으로만 변경. 기본 1 |
| 워커 poll | 1초 | |
| lease | 60초, 처리 중 갱신 | 벤치마크 후 조정 |
| 작업당 파서 시간 | 30초 | 초과 시 `TIMEOUT`. cancel이 즉시 종료를 보장하지 않음 |
| PDF 최대 페이지 | 100 | 통합 설계의 측정 전 후보 |
| 추출 최대 글자(UTF-16) | 100_000 | 통합 설계 후보. 초과 시 실패, 침묵 절단 없음 |
| 미리보기 page size | 기본 20, 최대 50 블록 | 응답 1MiB |
| 읽기 버퍼 | 8KiB | 기존 파일 검사와 같음 |
| DOCX 엔트리/해제 | 기존 1000 / 40MiB | 추출 시 재검사 |
| DOCX 압축비 | 제안 100:1 | 업로드 검사에 비율 한도가 없으면 추출에서 추가. 측정 후 확정 |
| 프로세스 내 동시 파서 | 1 | 1.5GB 예산 |

한도 초과·타임아웃·텍스트 부족은 부분 본문을 `SUCCEEDED`로 저장하지 않는다.

## 10. 화면

고급 편집기는 만들지 않는다. 읽기 전용 미리보기와 상태만 둔다.

- `/documents` 버전 이력, 준비 선택, 초안 입력, 제출 이력에서 해당 **정확한 버전**의 추출 상태·요청·미리보기로 이동한다.
- `QUEUED`/`RUNNING`은 진행 중으로 표시하고 완료로 바꾸지 않는다. 폴링 중 이전 응답은 무시한다.
- `SUCCEEDED`는 블록 페이지와 원본 다운로드를 함께 보여 주고, 사용자가 검토 완료를 누르게 한다.
- `OCR_REQUIRED`/`TEXT_INCOMPLETE`는 “텍스트를 충분히 읽지 못함, OCR·직접 확인 필요”로 표시한다. 빈 성공 화면을 주지 않는다.
- 실패 시 입력·요청 키를 유지한다. 명시적 재시도만 새 키를 만든다.
- 추출문으로 문항·답변을 자동 채우지 않는다. `automaticExtractionAvailable`를 이번 미리보기만으로 true로 바꾸지 않는다. 캡처 자동 판독은 별도다.
- BFF는 지정 UUID 경로만 중계하고 JSON 1MiB·CSRF/Origin을 기존과 같이 제한한다.

## 11. 이후 AI 연결 조건

AI 맞춤 생성은 이 설계의 구현 범위가 아니다. 연결할 때는 다음만 허용한다.

- 사용자가 검토 완료한 추출 ID
- 그 추출에 고정된 `documentVersionId`/`fileId`/sha256
- 초안이 이미 고정한 입력 버전과 일치할 것

최신 파일·최신 추출·미검토 성공문을 자동 입력으로 쓰지 않는다. 추출 실패 시 기존 직접 작성 흐름을 유지한다.

## 12. 인수 조건 행렬 (구현 후 검증 계획, 현재 미실행)

| ID | 조건 | 기대 |
|---|---|---|
| A1 | 소유 텍스트 PDF 버전 추출 | `SUCCEEDED`, 미리보기, 원본 바이트 불변 |
| A2 | 소유 DOCX 문단+표 | 기본 순서 텍스트, 레이아웃 동일 주장 없음 |
| A3 | 같은 키·같은 버전 재전송 | 현재 작업 반환, 새 행 없음 |
| A4 | 같은 키·다른 버전 | 409 `REQUEST_CONFLICT` |
| A5 | 숨긴 문서의 과거 버전 | 추출·미리보기 가능, 목록 복귀 없음, 제출본 유지 |
| A6 | 제출 이력의 고정 버전 | 읽기 가능, 제출 참조·파일·지원 상태 불변 |
| A7 | 초안이 고정한 입력 버전 | 추출 가능, 답변·revision·입력 참조 불변 |
| A8 | 버전 없는 READY 파일 ID | 404, 추출 없음 |
| A9 | PNG/JPEG | 거부 |
| A10 | 타인 버전/작업 | 404 |
| A11 | 암호화 PDF | `PDF_PROTECTED`, 복호화 시도 없음 |
| A12 | 스캔·무텍스트·희소 텍스트 PDF | 완전 성공 아님, OCR/검토 안내 |
| A13 | 혼합 PDF | 완료여도 완전성 UNVERIFIED·누락 가능/OCR 미실행 경고·검토 필요 |
| A14 | 페이지/글자/ZIP 한도 초과 | `LIMIT_EXCEEDED`, 부분 성공 저장 없음 |
| A15 | 명시적 재시도 | 새 작업, 이전 성공 유지 |
| A16 | lease 만료 후 이전 워커 게시 | 거부, 새 claim만 게시 |
| A17 | 프로세스 재시작 | `RUNNING` 복구, 가짜 성공 없음 |
| A18 | 워커 비활성 | 새 요청503·행 없음, 기존 작업 재전송/조회 유지 |
| A19 | 미리보기 페이지 | 각 응답 1MiB 이하 |
| A20 | 검토 전 | AI 입력 후보로 쓰지 않음 |
| A21 | 로그 | 원문·추출문·경로·비밀값 없음 |
| A22 | 요청 처리 중 문서 숨김 | 이미 고정된 작업은 계속, 재전송은 현재 작업 |

이 표는 계획이다. 테스트·CI·런타임 통과를 주장하지 않는다.

## 13. 구현 시 병렬 경계

루트가 계약·DDL·라이브러리 승인 여부를 먼저 고정한 뒤에만 구현한다. 파서 의존성은 **사용자 승인 전 설치하지 않는다**.

| 담당 | 범위 | 공통 계약 | 선행 |
|---|---|---|---|
| 루트 | DDL, 버전 확인, 승인, 통합·결합 검증 | 이 문서의 API·상태·출처 규칙 | 사용자 라이브러리 승인 |
| API/작업 | 입력 포트, 저장, 워커 claim/lease, 웹 API | `ExtractionView`, 오류 코드, 요청 키 | DDL |
| 파서 | `DocumentTextExtractor` PDFBox/POI 어댑터 | 스트림 입출력, 실패 코드, 한도, 자원 해제 | 라이브러리 승인 |
| 화면/BFF | 상태·미리보기·검토·재시도 | 정확한 `documentVersionId`, 1MiB, 자동 채움 없음 | API 계약 |

API와 파서는 출력 포트만 맞으면 병렬 가능하다. 화면은 계약이 고정되면 API 구현과 병렬 가능하다. 워커 없이 API만 열어 두는 중간 상태는 완료가 아니다. 캡처 OCR·AI 생성은 이번 병렬 범위에 넣지 않는다.

## 14. 루트·사용자 확인 항목

1. PDFBox/POI 사용 여부와 설치 승인. 버전은 루트가 확인.
2. 권장 저장안 C와 `content_extraction` 출처 XOR. 정확한 DDL·마이그레이션 번호.
3. 9절 한도 제안값의 벤치마크 후 확정.
4. 미리보기 page size와 1MiB 응답 한도.
5. 숨긴 문서 버전의 새 추출 허용(제출 이력 유지) — 이 설계의 기본안.

이 문서 작성만으로 기능 완료, 스키마 적용, 의존성 추가, 테스트 통과를 의미하지 않는다.
