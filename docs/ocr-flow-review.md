# 캡처 OCR 연동 검토 (기존 추출 구현 기준)

2026-12-21. **검토만 수행. 설치·코드·마이그레이션·실행 검증 없음.** 기준은 V14와 로컬 문서 추출 구현, [준비 계약](preparation-contract.md), [캡처 판독 설계](capture-recognition-design.md), [통합 설계](content-extraction-plan.md), 준비 화면이다. 이전 문서 추출 검증 건수는 이번 OCR 성공으로 쓰지 않는다.

## 1. 현재 구현과 공백

- V14 `content_extraction`은 `kind='DOCUMENT_TEXT'`, `document_id`/`document_version_id`/`version_no` NOT NULL, 문서 버전 복합 FK, `pipeline_version='doc-text-v1'`, PDF `page_count` 1~100, 버전 단위 미종료 유일, `retry_of`의 `(id, owner_id, document_version_id)` FK다. 캡처 XOR 컬럼은 없다. V14 파일은 유지하고 **V15에서만** 확장한다.
- `question_capture`는 `(id, application_id, owner_id, file_asset_id)` 유일키가 없다. V15에서 추가한 뒤 캡처 작업 복합 FK의 대상으로 쓴다. `job_application (id, owner_id)`, `file_asset (id, owner_id)`는 이미 있다.
- 예약은 `findOwnedReadySource`→문서 지문→`DocumentTextParser.engine`이다. 워커1·소유자 미종료 3·같은 출처 미종료 1·claim/lease/최대 3회는 문서 작업만 처리한다. `ClaimedJob`에 `kind`가 없고 완료 SQL은 문서 성공 CHECK에 맞춰져 있다.
- `GET /api/extractions/{id}`와 preview/review, 프론트 `isExtractionView`는 `kind:"DOCUMENT_TEXT"`, 문서 ID, `versionNo>0`, 문서 경고를 정확한 키로 검사한다. 캡처 작업에 가짜 문서 ID나 `versionNo=0`을 넣으면 기존 화면 가드가 깨지거나 잘못된 문서로 읽힌다.
- 준비 GET은 `automaticExtractionAvailable=false` 고정, 프론트도 `false`만 허용한다. 캡처 업로드는 10MiB·한 변 30000·4000만 화소다. OCR 전용 한도는 없다. 백엔드 개발 이미지에 Tesseract는 없다.

## 2. 런타임 제안 (미승인·미가용)

루트 제안은 **로컬 Tesseract 5.5.6 native CLI, `kor`+`eng`** 이다. 현재 환경에 없고 사용자 승인 전이다. 승인 전에는 설치·이미지 변경·가짜 판독 성공을 하지 않는다. 미구성 동안 새 캡처 예약/새 재시도만 503 `EXTRACTION_UNAVAILABLE`·행 없음, `automaticExtractionAvailable=false`를 유지한다. 기존 동일 키 재전송·조회는 엔진 가용성보다 먼저 저장된 결과를 반환한다. native CLI는 기존 backend 이미지 내부에 추가하는 안이며, 호스트 설치는 추천하지 않는다. 설치 전 확인 대상은 이 컨테이너 내부 실행 구성이다.

## 3. V15 DB 델타

V15는 기존 DOCUMENT_TEXT 행을 보존한 채 제약을 교체한다.

- `kind IN ('DOCUMENT_TEXT','QUESTION_CAPTURE')`.
- 출처 XOR: 문서는 기존 네 컬럼+문서 복합 FK, 캡처는 `application_id`+`capture_id`+같은 소유자 `file_asset_id`. 문서 쪽 세 컬럼은 캡처 행에서 NULL 허용. 캡처 행의 `version_no`도 NULL. 더미 UUID/0 금지.
- 캡처 복합 FK: `(capture_id, application_id, owner_id, file_asset_id)` → `question_capture` 신규 유일키. 지원 `(application_id, owner_id)` FK 추가.
- `pipeline_version`: 문서는 `doc-text-v1`, 캡처는 `capture-ocr-v1`.
- 성공 시 문서 PDF만 `page_count` 1~100, DOCX·캡처는 NULL. 캡처 성공은 불변 `extracted_text`와 버전 있는 후보 JSON 스냅샷. 후보 전용 테이블·`question` FK는 두지 않는다.
- 미종료 유일: 기존 `(owner_id, document_version_id)` 유지, 캡처는 `(owner_id, capture_id) WHERE kind='QUESTION_CAPTURE' AND status IN QUEUED/RUNNING`.
- `retry_of`는 같은 소유·같은 종류·같은 출처의 FAILED만. 문서 전용 retry FK는 종류별 복합 유일/검사로 교체한다.
- 소유자 미종료 3 카운트는 두 종류를 합친다. 요청 유일 `(owner_id, kind, request_id)`는 유지하고, 캡처 지문은 `captureId`+`retryOf`다.

## 4. API·읽기 게이트

문서 경로·`ExtractionView`·문서 BFF·`isExtractionView`는 그대로 둔다. 캡처는 종류 전용 경로와 유니온 가드를 쓴다.

- `POST /api/applications/{appId}/preparation/captures/{captureId}/extractions` `{requestId,retryOf?}` → 새 작업 202, 동일 명령 200. 실패 재시도도 같은 POST.
- `GET /api/applications/{appId}/preparation/extractions?captureId=&page=&size=` 요약 페이지. 원문·후보 제외.
- 작업/미리보기: 캡처 전용 `GET .../preparation/extractions/{jobId}` 및 `/preview`, 또는 공통 `/api/extractions/{id}`를 `kind` 유니온으로 반환. 문서 클라이언트는 기존 가드를 유지하고 캡처 응답을 문서 뷰로 읽지 않는다. 캡처 `POST .../review`는 받지 않는다. 문항 확인은 기존 `PUT .../questions`다.
- 처리 순서: **부모 소유자·휴지통 먼저** → 같은 키 저장 결과 → 그다음 제공자 가용성·현재 캡처 숨김·`PREPARING`·OCR 한도. 숨긴 캡처의 같은 키 재전송은 현재 저장 결과를 주고 캡처를 되살리지 않는다. 새 예약만 활성 `PREPARING`+활성 캡처.
- 조회: 소유자+활성 부모(비휴지통). 숨긴 캡처·`SUBMITTED` 이력은 허용하고 `sourceHidden` 배너를 준다. 휴지통은 조회·재전송 모두 404.
- 요청 JSON은 작게, 응답 1MiB. BFF 허용 목록·Origin/CSRF를 준비 경로와 맞춘다. 파일 바이트는 기존 인증 다운로드만 쓴다.

## 5. 워커·완료·한도

- 기존 worker1·poll 1초·lease 60초·claim 3회를 두 종류가 공유한다. claim 후 `kind`로 분기한다. 문서는 현재 `DocumentTextParser` 경로를 유지한다. 캡처만 새 출력 포트(예: `CaptureOcrProvider`)로 내보내고, 도메인/애플리케이션에 Tesseract·프로세스 SDK를 두지 않는다. 문서 생성의 `findOwnedReadySource`·property·파서 이름은 큰 재작성 없이 유지한다.
- **휴지통 정책(확정 권고): 새 claim에서 부모 휴지통이면 OCR을 실행하지 않고 `FAILED`/`SOURCE_UNAVAILABLE`로 끝낸다.** skip 후 대기 유지는 공유 quota 3을 점유하므로 쓰지 않는다. 이미 RUNNING인 캡처 완료는 후보 스냅샷을 저장할 수 있으나 문항·준비 revision은 바꾸지 않는다. 문서 작업 완료는 지원 휴지통과 무관하며, 캡처 완료가 다른 지원·문서 작업을 무효화하지 않는다.
- 캡처 숨김·`SUBMITTED` 뒤 늦은 완료도 당시 후보를 이력으로 남길 수 있다. 현재 문항 자동 갱신·자동 확인은 없다.
- 업로드 한도와 OCR 한도를 분리한다. 업로드 통과 파일이라도 OCR 입력(재검사 바이트·화소·변) 초과는 예약 시 **413**과 안전한 코드, 실행 중 초과·시간 초과·빈 원문·잘못된 후보는 작업 `FAILED`와 기존/추가 안전 코드(`LIMIT_EXCEEDED`/`TIMEOUT`/`NO_EXTRACTABLE_TEXT`/`PARSE_FAILED`/`SOURCE_UNAVAILABLE`)로 구분한다. 부분 원문을 성공으로 저장하지 않는다. 수치는 측정 전 후보이며 업로드 10MiB/4000만 화소를 OCR 보장값으로 쓰지 않는다.

## 6. 후보·문항·화면

- 1차에서 OCR 원문의 문항 경계는 신뢰하지 않는다. 성공 결과는 원문 블록+후보 JSON이다. 후보를 만들 때도 원문 전체를 문항으로 쓰지 않고, 100000자 원문을 조용히 여러 문항으로 나누지 않는다. 화면은 원문 블록을 보여 주고 사용자가 문구를 고친다.
- 후보 `candidateId`는 작업·위치마다 안정적이다. 문항 UUID는 **사용자 반영 명령에서만** 만들고 `PUT` 재시도에 재사용한다. 자동 중복 제거·제한/단위/공백 추정 없음. 불명확하면 `limitValue=null`, `limitUnit=UNKNOWN`, `spacePolicy=UNKNOWN`, `confirmed=false`.
- 반영은 로컬 초안만. 저장은 기존 PUT, 최대 30문항·문구 1~5000·기존 제한 규칙. stale revision 409는 수동 편집을 유지하고 자동 병합하지 않는다. 정규 문항 확인은 사용자 PUT 확인이다.
- 준비 화면 폴링은 이전 요청 종료 후, 종료·이탈 시 중단. 같은 지원 abort/세대 검사. dirty 초안을 늦은 조회·폴링이 덮지 않는다. 수동 편집 중 후보 반영은 비교 확인 후에만 로컬 적용. 지원 전환 시 이전 판독 요청을 무효화하되 작성 중 문항은 유지한다. `SUBMITTED`는 이력 조회만.

## 7. 검증 행렬과 다음 단계

스텁/미구성 검사와 실제 Tesseract 검사를 분리한다. 스텁 성공·503·문서 추출 기존 건수는 실제 OCR 성공이 아니다.

| 구분 | 확인할 내용 |
|---|---|
| 스텁/계약 | V15 XOR/FK/NULL/quota 공유, 202/200/재전송/숨김 재전송 비부활, 휴지통 claim `SOURCE_UNAVAILABLE`, 문서 뷰 호환, 후보 미확인, PUT 409 유지, 폴링이 dirty를 유지 |
| 실제 OCR | 승인·설치 후에만 합성 PNG/JPEG `kor`+`eng`, 한도 413/`FAILED`, 원문 보존, 문항 자동 미반영. 정확도·시간·메모리는 별도 |

실행 위치는 [공통 도입안](capture-ocr-adoption-plan.md)의 기존 backend 컨테이너 내부로 통일한다. 호스트 설치는 추천하지 않는다. 사용자에게 이 구체적 native 구성 도입을 확인한 뒤 엔진 smoke → V15·공통 포트 고정 → 작업 API/워커 분기, OCR 어댑터, 준비 화면/BFF를 병렬로 나눌 수 있다. 이번 문서는 구현 계약 초안이며 기능 완료가 아니다.
