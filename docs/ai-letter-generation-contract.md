# AI 맞춤 자기소개서 수정안 계약 (2026-12-22)

최신 상태: 공급자 중립 작업 큐·후보 검토·명시적 새 AI 초안 가져오기를 구현하고 통합 검증했다(12월27일 최종 확인). **실제 공급자·모델·SDK·외부 전송은 미연결**이다. 아래 1~8절은 설계 근거이며 정확한 현재 API는9절, 실행 결과는 [검증 기록](ai-letter-generation-validation.md)을 따른다.

설계 근거: 아래1~8절은 구현 전 검토 기록이다. 공급자 중립 내부 흐름은9절의 계약과 V16으로 구체화했다. 실제 모델 품질은 미검증이다. 실제 AI·Gmail·SDK 설치·외부 호출은 하지 않았다. 기준은 [초안](letter-draft-contract.md), [확정](letter-confirmation-contract.md), [문서 추출](local-document-extraction-contract.md), [캡처 OCR](capture-ocr-contract.md), [데이터 모델](data-model.md) 12·13·17·18절, [아키텍처](architecture.md)다. 기존 입력 포트 `LetterOperations`와 출력 포트 `LetterStore`는 수동 초안·답변 저장·확정·fork를 제공한다. 입력 포트 `ExtractionOperations`와 출력 포트 `ExtractionStore`의 검토된 DOCUMENT_TEXT를 사용하며 캡처 작업 원문을 직접 AI 입력으로 쓰지 않는다.

## 1. 첫 구현 조각

업로드한 기본 이력서·기본 자기소개서의 **정확한 문서 버전** + 그 버전의 **검토된 문서 추출** + 당시 공고 5필드 + **전부 확인된 문항**으로 독립 수정안을 만드는 비동기 작업을 제안한다. 성공은 불변 작업 결과일 뿐이다. 사용자가 검토 후 명시적으로 가져올 때에만 기존 `letter_version`/`letter_input`/`letter_answer`에 새 AI DRAFT를 원자 생성한다. 이후 기존 중간 저장·확정 흐름을 쓴다. 문항별 재생성, 기존 초안 덮어쓰기, 캡처 OCR 원문 입력, 자동 확정·제출, Gmail, 편집기, 자동 제출은 넣지 않는다.

```mermaid
flowchart LR
    A[문서 추출 검토와 문항 확인] --> B[전송 자료와 예산 확인·동의]
    B --> C[생성 작업·입력 고정]
    C --> D[외부 호출]
    D --> E[불변 수정안 검토]
    D -->|응답 유실| U[불확실 이력·자동 재호출 없음]
    E -->|사용자 가져오기·현재 입력 일치| F[새 AI DRAFT]
    F --> G[사용자 수정·확정·복사]
```

## 2. 보존

원본 파일·문서 버전·`content_extraction` 본문·현재 `preparation_source`·기존 MANUAL/CONFIRMED 초안·`submitted_document`·지원/준비/전체 revision은 생성 작업이 바꾸지 않는다. 문서 전문·추출 본문을 새 문서 행으로 복제하지 않는다. 근거는 버전 ID와 추출 ID+검토 revision 참조다.

## 3. 입력 게이트

요청은 소유 PREPARING 지원, 정확한 `applicationRevision`과 `preparationRevision`, 활성 문항 1~30개 전부 확인, 역할별 현재 선택과 같은 `documentVersionId`만 받는다. 첫 조각은 RESUME과 COVER_LETTER 두 역할을 요구하며 부족하면 행 없이409 `SOURCE_REQUIRED`다. 기존 수동 초안의 선택0~2개 정책은 바꾸지 않는다. 각 `DOCUMENT_TEXT` 추출은 같은 소유자·정확한 버전·SUCCEEDED·`reviewed=true`·같은 검토 revision이어야 한다. 검토 뒤에도 completeness는 `UNVERIFIED`다. 상시 경고만으로 거절하지 않되 `incompleteSourceAcknowledged:true`를 별도로 요구한다. 실패·빈 본문·스캔 PDF의 무텍스트는 외부 호출 없이409 `SOURCE_TEXT_MISSING`다. 없는 경력·사실을 만들지 않도록 지시하지만 서버가 사실 여부를 증명하지는 못한다.

전송 동의는 업로드·추출 검토·문항 확인과 별개다. `externalTransmissionConfirmed:true`와 선택한 공급자/모델·한도 정책 버전을 고정해야 작업을 만든다. 해당 요청의 정확한 버전에서 검토한 **본문 텍스트**와 공고5필드·확인 문항만 전송한다. 파일 바이너리·캡처 이미지·다른 지원·메일·비밀 설정·개인 키트는 보내지 않는다. `sourceUrl`은 저장된 문자열이며 모델이나 서버가 열지 않는다. 전송 전 실제 공급자·자료 범위·예산을 보여 준다.

## 4. 작업 테이블 선택

`content_extraction` 재사용은 하지 않는다. 그 테이블은 문서 XOR 캡처, 로컬 파서/OCR, 단일 파일 본문, 공유 worker·미종료 3·60초 lease다. 생성은 복수 입력, 외부 호출, 구조화 답변, 다른 실패·민감 프롬프트 수명이다. 종류 컬럼만 늘리면 파서 작업과 섞인다.

미래 마이그레이션에서 `letter_generation_job`과 최대2행의 `letter_generation_input`을 제안한다. 후자는 기존 `letter_input`이 아직 없는 비동기 작업의 입력 수명을 가지며, 소유자·문서·정확 버전/파일·추출 ID를 복합 FK로 연결하고 검토 revision을 고정한다. JSON에 ID만 넣어 FK를 우회하지 않는다. 공고·문항·제한은 서버가 검증한 불변 스냅샷, 공급자 결과는 불변 구조화 답변이다. 문서 전문을 새 문서로 복제하지 않는다. 실제 초안은 명시적 가져오기 때 기존 편지3테이블을 재사용한다. 기존 V1~V15는 수정하지 않는다.

`letter_version.origin=AI`와 생성 작업 출처/가져오기 유일키, exact-source FK의 구체 DDL은 구현 때 확정한다. 현재 MANUAL만 받는 DB CHECK·프론트 가드·DTO를 함께 확장해야 한다. 기존 CONFIRMED fork가 AI 출처/부모 계보를 잃지 않도록 원본 출처를 보존한다. 상태는 DRAFT/CONFIRMED를 유지하고 GENERATING을 편지에 넣지 않는다.

## 5. 작업 수명·동시성

상태 제안은 QUEUED→RUNNING(아직 미전송)→DISPATCHED→SUCCEEDED/FAILED 또는 OUTCOME_UNKNOWN이다. 짧은 트랜잭션에서 요청 지문·두 부모 revision·공고/문항·입력 참조·동의/정책 버전을 고정한다. 외부 호출 중 DB 잠금은 잡지 않고 완료는 유효 claim token/세대/lease CAS로만 게시한다. 파서 큐/worker는 공유하지 않는다.

미전송 claim만 제한적으로 회복한다. **DISPATCHED 뒤 시간 초과·응답 유실·재시작은 자동 재호출하지 않고 OUTCOME_UNKNOWN으로 남긴다.** DB 멱등성과 lease fencing은 외부 중복 과금을 막는 보장이 아니다. 실제 공급자의 멱등 키 지원은 확인 전 가정하지 않는다. 재요청은 별도 키·명시적 중복 비용 가능성 확인·새 전송 동의를 요구한다. 전송 직전 부모 소유/비휴지통/PREPARING을 재검사하며 부적합하면 전송 없이 실패한다.

초기 한도 제안은 소유자 미종료1·외부 호출90초·lease120초·입력합계10만 UTF-16자다. 입력 상한은 작업 생성 전에413으로 거절하며 조용히 자르지 않는다. 출력 토큰/모델 문맥·호출당/월 비용 한도는 공급자 선택 후 확정한다. 이 수치는 무료·품질·실제 비용 보장이 아니다.

소유권·휴지통 검사를 먼저 하고 `(owner_id, request_id)` 동일 지문 재전송은 공급자 가용성·현재 제출 상태보다 먼저 저장된 작업을200으로 반환한다. 다른 입력이면409 `REQUEST_CONFLICT`. 새 행은 공급자가 구성된 뒤의 구현에서만202다. 미구성은503 `LETTER_GENERATION_UNAVAILABLE`/행 없음이다. 기존 작업·편지 조회는 유지한다. 확정 실패의 재시도는 새 requestId와 같은 지원의 FAILED `retryOf`, OUTCOME_UNKNOWN 재요청은 추가 비용 확인/동의까지 요구한다. 지원당 미종료1개는409, 소유자 미종료1개 초과는429다. 미종료는 QUEUED/RUNNING/DISPATCHED이며 OUTCOME_UNKNOWN은 자동 실행 없이 끝난 이력으로 보관한다.

호출 중 선택·문항·공고가 바뀌거나 지원 완료/휴지통으로 바뀌어도 늦은 결과는 작업의 불변 후보로만 남긴다. 수동/확정/제출본은 갱신하지 않는다. 대상 `letterId`를 받거나 빈 수동 초안을 교체하는 API는 두지 않는다. 휴지통은 결과 조회도404, 지원 완료는 이력 조회만 가능하다.

API 제안: POST `/api/applications/{id}/letter-generations`로 예약, GET 목록/단건으로 작업과 후보를 조회한다. 가져오기는 POST `/{jobId}/import`의 별도 명령이다. 지원→작업 순서로 잠근다. 소유권/휴지통 확인 뒤 같은 가져오기 명령은 현재 제출 상태보다 먼저 기존 초안을 반환한다. 새 가져오기는 PREPARING·성공 작업·현재 두 부모 revision과 고정 스냅샷의 일치를 요구한다. 달라졌으면409 `GENERATION_STALE`이며 새 생성/수동 작성으로 안내한다. 작업당 초안은 최대1개다. 저장 후보 가져오기는 공급자 비활성에서도 가능하고 외부 호출/추가 비용을 발생시키지 않는다. 요청/응답의 정확한 JSON·지문 필드는 구현 계약에서 확정한다.

## 6. 모델 출력과 편지

미래 출력 포트는 SDK·HTTP 타입 없는 자료와 구조화 후보만 주고받는다. 도구·검색·URL 방문은 없고, 문서·공고·문항은 신뢰하지 않는 데이터로 취급한다. 결과는 문항 ID 집합·개수가 정확해야 하며 순서는 서버 스냅샷 순으로 정렬한다. 기존 `LetterAnswerText`의 최대20000 UTF-16자·LF/TAB 외 제어문자 거부와 확정 계약의 code point/White_Space 규칙을 재사용한다. 알려진 CHARACTERS+공백 규칙 초과는 실패, BYTES/UNKNOWN은 임의 인코딩·공백 기준으로 통과 판정하지 않는다. 부분 답변·자동 절단 성공은 없다. `usedSourceKinds`는 요청에 실제 있는 출처만 허용하되 출처 표시는 사실성의 증명이 아니다. 경력이 부족하면 추가 정보를 요청하도록 하며 실제 사실 검증과 최종 검토는 사용자에게 남긴다.

성공 작업은 후보·검증 결과만 저장한다. 명시적 가져오기 트랜잭션에서만 origin AI/status DRAFT/revision0/confirmedAt null의 새 편지와 고정 입력·답변을 생성한다. 기존 확정 명령과 실제 사이트 제한 확인을 그대로 거치며 자동 확정·복사·제출 확인은 없다.

## 7. 민감 정보·검증 구분

프롬프트·추출 본문·공고 본문·응답·키는 로그·API 오류 본문·이 저장소에 남기지 않는다. 로그는 작업 ID와 실패 코드만 허용한다. 이 단계에서 SDK를 설치하거나 외부 호출을 하지 않는다.

| 구분 | 의미 |
|---|---|
| 스텁 계약 검증 | 가짜 포트로 게이트·409/503·CAS·무덮어쓰기·고아 초안 없음을 본다. 모델 품질이 아니다 |
| 실제 공급자 검증 | 키·전송·비용 승인 후 별도. 이 문서는 그 통과를 주장하지 않는다 |

화면은 미래 호출 전 정확한 파일명·버전과 회사/모집명을 보여주고 전송 확인을 받는다. 확인 없이 호출하지 않는다. 자동 전송 완료로 표시하지 않는다.

호출 전 거부는 행을 만들지 않는다. 400 `CONSENT_REQUIRED`/`INVALID_LETTER`, 404는 없는 지원·추출, 409는 3·5절과 `SOURCE_TEXT_MISSING`이다. 작업을 만든 뒤의 FAILED만 `OUTPUT_INVALID`/`OUTPUT_LIMIT_EXCEEDED`/`LIMIT_EXCEEDED`/`PROVIDER_ERROR`/`TIMEOUT`/`WORKER_INTERRUPTED`를 쓴다. 공급자 원문 진단은 저장하지 않는다.

## 8. 루트가 사용자에게 물을 항목

다음 공급자/모델·자료 보관/학습 정책·외부 전송 범위·저장소 밖 키 설정·호출당/월 예산을 구체적인 도입안으로 확인한다. 공급자 선정 전에도 출력 포트·지속 작업·미구성503·사용자 검토 화면과 스텁 계약 검사는 구현할 수 있다. 특정 SDK·실제 외부 호출·비용 발생은 아직 승인·설정·실행하지 않았다. 이 문서 작성 자체를 기능 구현이나 실제 모델 검증으로 표시하지 않는다.

## 9. 공급자 중립 구현 계약 고정 (2026-12-22 구현, 12월27일 검증 확인)

12월27일 전송 대상 동의 보완: 새 화면은 확인한 `expectedProviderName`/`expectedModelName`을 요청에 넣고, capability 조회 뒤 구성이 바뀌면 서버가409 `GENERATION_POLICY_CHANGED`/행 없음으로 거절한다. 화면은 전송 대상을 다시 읽고 동의를 초기화한다. 자세한 이전 요청 호환·누락/null 구분·검증 결과는 [전송 대상 계약](generation-consent-binding-contract.md)을 따른다. 현재 정책 `letter-generation-v1`은 내부 검사용이고 운영 제공자는 미구성이다. 실제 제공자 도입 때 데이터 정책·예산도 정책 버전과 결합해야 한다.

이번 조각은 F08의 지속 작업·후보 검토·새 초안 가져오기다. 실제 공급자는 연결하지 않는다. 미구성 어댑터는 새 예약을503으로 거절하고 행을 만들지 않는다. 기존 성공 후보 가져오기와 조회는 공급자 가용성을 요구하지 않는다. 실제 모델 품질·전송·비용 검증을 이 조각의 완료 조건으로 대체하지 않는다.

| 경로 | 고정 계약 |
|---|---|
| GET `/api/applications/{id}/letter-generations/capability` | `{available,policyVersion,providerName,modelName}`. 미구성은 `false,null,null,null`; 공급자·모델·예산을 만들어 표시하지 않음 |
| POST `/api/applications/{id}/letter-generations` | `{requestId,applicationRevision,preparationRevision,inputs,incompleteSourceAcknowledged,externalTransmissionConfirmed,policyVersion,retryOf,possibleDuplicateCostAcknowledged,expectedProviderName,expectedModelName}`. 새 예약202/동일 재요청200. 두 기대 이름이 없는 이전 body는 저장 결과 재조회 호환용 |
| GET 같은 collection | 기본 `page=0,size=20`, size1~100, page0~2147483647. `{items,page,size,totalElements,totalPages}`. 목록은 작업 메타데이터만 포함 |
| GET `/{jobId}` | 아래 상세. 후보 전문은 이 경로에서만 조회 |
| POST `/{jobId}/import` | `{requestId}`. 새 AI 초안201/같은 명령 재전송200. 기존 `LetterView` 응답 사용 |

입력 배열은 RESUME·COVER_LETTER 각 한 개이며 `{kind,documentVersionId,extractionId,reviewRevision}`를 받는다. 정확한 문서/파일/소유자와 표시명은 서버에서 결정한다. 목록 항목은 `{id,applicationId,status,applicationRevision,preparationRevision,policyVersion,providerName,modelName,retryOf,importedLetterId,failureCode,createdAt,startedAt,completedAt}`이다. 상세는 여기에 `posting,inputs,questions,candidate`를 포함한다.

`posting`은 기존 공고5필드이며 상세 `inputs`는 기존 `LetterInputView`의 `{kind,documentId,documentVersionId,versionNo,documentTitle,file}`에 `extractionId,reviewRevision`을 추가한다. 문항은 `{questionId,position,prompt,limitValue,limitUnit,spacePolicy}`다. `candidate`는 성공 전 null, 성공하면 `{answers:[{questionId,text,usedSourceKinds}],warnings}`다. 출처 종류는 `RESUME,COVER_LETTER,POSTING,QUESTION`만 허용한다. 기존 `LetterView`와 목록 응답 형태는 유지하고 `origin`에 AI를 허용한다.

목록에서 모든 답변을 읽지 않도록 전문을 분리한다. BFF는 상세의 합법적인 최대 답변량을 수용하며, 요청 본문 한도와 추출 텍스트 합계10만 UTF-16자 한도는 서로 별개다. 구현 파일·실행 결과·스키마 보존 검증은 통합 후 별도 검증 기록과 인수인계에 기록한다.
