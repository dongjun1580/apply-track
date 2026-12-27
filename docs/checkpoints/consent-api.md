# Checkpoint: consent-api

- Updated (UTC): 2026-12-26T22:25:00Z
- Work item: F08 생성 전송 대상 동의 결합 (백엔드)
- Branch: 조회하지 않음 (git 미실행)
- Worktree: /mnt/h/apply-track-consent-api
- Existing commit before this checkpoint: 조회하지 않음

## Settled contract

- POST `/api/applications/{id}/letter-generations` body에 optional `expectedProviderName`/`expectedModelName`을 추가했다. 둘 다 없으면 이전 재요청 형식을 허용한다.
- 이름은 trim 일치, 길이 1~64 UTF-16, ISO 제어문자 없음. 한쪽만 있음·명시적 null·빈 값·공백 패딩·제어문자·잘못된 타입은 웹 경계 400 `INVALID_LETTER`.
- 루트 통합에서는 웹의 두 입력을 JsonNode로 받아 누락과 명시적 null/다른 타입을 구분한다. 문자열만 내부 입력 포트에 전달하며 새 의존성은 없다. 초안의 null 처리 어노테이션은 사용하지 않는다.
- 소유/비휴지통 확인 뒤 기존 `(owner, requestId)` 지문 재전송은 제공자 가용성·제출 상태보다 먼저 저장된 작업을 반환한다. 기대 이름이 있으면 저장 `provider_name`/`model_name`과 별도 비교하고, 다르면 409 `REQUEST_CONFLICT`.
- 새 작업: 미구성 503 `LETTER_GENERATION_UNAVAILABLE`/행 없음 유지. 구성됐는데 이름 없으면 400 `CONSENT_REQUIRED`/행 없음. 현재 이름과 다르면 409 `GENERATION_POLICY_CHANGED`/행 없음/호출 없음.
- 현재 제공자/모델은 지역 스냅샷을 한 번 읽어 비교와 저장에 같이 쓴다. 지문 알고리즘·마이그레이션·SDK·운영 제공자 구성은 바꾸지 않았다. 운영은 계속 미구성이다.
- 이전 9인자 생성자 호환을 HTTP/application DTO에 유지했다.

## Progress

백엔드 생산 코드와 PG/HTTP 검사를 작성했다. 가짜 제공자 HTTP fixture는 bound 이름 `fake-provider`/`fake-model`을 보낸다. 미구성 503과 의도적 legacy 재요청 검사만 이름 없는 이전 body를 유지한다.

검토 가능한 구현 상태이며 실행 검증 전이다. 커밋하지 않았다.

## Validation

미검증. 컴파일, 단위/PG, MockMvc, bootJar, git, Docker, 네트워크를 실행하지 않았다. 미검증 상태를 완료로 쓰지 않는다.

추가한 검사 의도:
- 이름 불일치 새 요청 409, 작업/입력 0행, 제공자 호출 0
- bound 이름 저장 성공
- 제공자 꺼짐·지원 제출 뒤 legacy body 재요청 200
- 재요청 이름 불일치 409 `REQUEST_CONFLICT`
- 구성 상태에서 이름 없는 새 요청 400 `CONSENT_REQUIRED`
- 제어문자/null/partial/trim/길이/타입 400 `INVALID_LETTER`
- 미구성은 이름 유무와 관계없이 503

## Running commands / sessions

None

## Blockers

None

## Next action

루트가 컴파일·관련 PG/HTTP 검사·회귀를 실행하고 화면/BFF 동의 결합과 통합한다.

## Changed files

- backend/src/main/java/com/applytrack/lettergeneration/domain/LetterGenerationExpectedTarget.java
- backend/src/main/java/com/applytrack/lettergeneration/application/CreateLetterGenerationInput.java
- backend/src/main/java/com/applytrack/lettergeneration/application/LetterGenerationFailure.java
- backend/src/main/java/com/applytrack/lettergeneration/application/LetterGenerationService.java
- backend/src/main/java/com/applytrack/lettergeneration/adapter/web/CreateLetterGenerationRequest.java
- backend/src/main/java/com/applytrack/lettergeneration/adapter/web/LetterGenerationController.java
- backend/src/main/java/com/applytrack/lettergeneration/adapter/web/LetterGenerationErrorResponses.java
- backend/src/main/java/com/applytrack/lettergeneration/adapter/persistence/JdbcLetterGenerationStore.java
- backend/src/test/java/com/applytrack/lettergeneration/adapter/LetterGenerationHttpTests.java
- docs/checkpoints/consent-api.md
