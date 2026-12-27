# Checkpoint: openai-http

- Updated (UTC): 2026-12-27T07:20:00Z
- Work item: OpenAI HTTP 자기소개서 제공자 어댑터와 루프백 검사
- Branch: 조회하지 않음 (git 미실행)
- Worktree: H:/apply-track-openai-http
- Existing commit before this checkpoint: 조회하지 않음

## Scope

계약 `docs/openai-letter-integration-contract.md`의 HTTP 담당 범위 중 이번 요청분.

- `adapter/openai`의 `OpenAiLetterGenerationProvider`
- 루프백 `HttpServer` 검사와 예산 spy
- `compose.yaml` / `.env.example`에 `OPENAI_API_KEY`, `OPENAI_LETTER_GENERATION_ENABLED=false`만 추가
- 설정 Bean·코어·예산 서비스·화면은 수정하지 않음

## Implementation notes

- 공개 생성자 `(boolean enabled, String key, GenerationBudgetOperations budget)`
- 운영 POST 목적지는 `https://api.openai.com/v1/responses`로 고정. 패키지 전용 생성자만 loopback HTTP URI를 받는다.
- 정책은 `GenerationBillingPolicy.OPENAI` (`openai-letter-v1`, `gpt-5.4-mini-2026-03-17`, store false, 출력 8000).
- `available()`은 활성 플래그와 정상 키가 모두 있을 때만 true.
- generate 순서: 요청 직렬화 → UTF-8 바이트+2048 예약 → HTTP. 호출 한도/문맥 초과는 예약·HTTP 없이 `LIMIT_EXCEEDED`.
- usage를 먼저 읽어 정산한 뒤 completed·정확 모델·단일 구조화 답변·문항 ID·출처 종류를 검사한다.
- usage 없음·전송 실패·시간 초과·8MiB 초과·리다이렉트는 hold 후 `outcomeKnown=false`. 재시도 없음.
- 오류 메시지에 키·원문·응답 본문을 넣지 않는다.

## Progress

어댑터·루프백 검사·Compose/example 매핑·체크포인트를 작성했다. 공통 예산 레코드가 도착한 뒤 실제 `GenerationBudgetOperations`/`GenerationBillingPolicy`/`GenerationProviderFailure` 시그니처에 맞췄다.

## Validation

미검증. 사용자 요청에 따라 git, 빌드, 테스트, 네트워크 명령을 실행하지 않았다. 컴파일·루프백 검사·실제 OpenAI 호출·유료 과금은 확인하지 않았다. 미검증 상태를 완료로 쓰지 않는다.

## Running commands / sessions

None

## Blockers

제공자 Bean 선택과 Spring 설정 연결은 이번 요청 범위 밖이다. 통합 담당이 설정 조립 후 검증해야 한다.

## Next action

통합 담당이 예산 코어·제공자 Bean 선택과 함께 컴파일 및 루프백 검사를 실행한다. 실제 키 설정 전 유료 호출은 하지 않는다.

## Changed files

- `backend/src/main/java/com/applytrack/lettergeneration/adapter/openai/OpenAiLetterGenerationProvider.java`
- `backend/src/test/java/com/applytrack/lettergeneration/adapter/openai/OpenAiLetterGenerationProviderTests.java`
- `compose.yaml`
- `.env.example`
- `docs/checkpoints/openai-http.md`
`n통합 검토: feature/openai-http, 기반0902ae9 / 공통계약 f7f3054 수신. Cursor 종료. 예약 중복·불가 unknown 처리, per-call 실패 구분, sendAsync 전체 본문 대기 제한과 키 헤더 문자 검사를 보완했다. 빌드/테스트 미실행, 통합 담당 실행 예정.
후속 독립 리뷰: Responses 공식 structured outputs 문서에서 system/user input과 text.format JSON schema 형태를 대조했다. InterruptedException 경로에서 진행 중 HTTP future 취소를 추가하고 예약 저장의 일반 RuntimeException은 결과 불명으로 보수 처리했다. 테스트 미실행(통합 담당 실행).
후속 계약 보완: 구조화 출력 questionId enum을 실제 요청 문항 ID 목록으로 제한하고, 한국어 답변과 고유명사 보존 지시를 추가했다. 루프백 요청 본문 검사도 추가. 테스트 미실행(통합 담당 후속 실행).

통합 최종 확인: 호출당 실패의 기대코드를 LIMIT_EXCEEDED로 수정한 뒤 최종 루프백20개를 실행해 모두 통과했다. 실제 외부 모델 호출은 없으며 전체 결과는 docs/openai-letter-validation.md를 따른다.
