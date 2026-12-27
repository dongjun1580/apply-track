# OpenAI 자기소개서 연결 구현 계약 (F08, 2026-12-27)

사용자는 직전 제안의 OpenAI GPT-5.4 mini·앱 월예산$5에 대해 “다음 진행해”로 진행을 요청했다. 서버 어댑터와 예산 제어를 구현한다. 로컬 키 설정은 없음으로 확인했으며 비밀값을 출력하지 않았다. 실제 호출/품질은 키 설정 후 별도 확인한다. 새 SDK/라이브러리/실행환경은 도입하지 않고 기존 Java HttpClient·Jackson·PostgreSQL을 사용한다. [공급자 제안](ai-provider-proposal.md)·[생성 계약](ai-letter-generation-contract.md)·[전송 대상 동의](generation-consent-binding-contract.md)를 따른다.

## 고정 정책과 HTTP

- 제공자 `OpenAI`, 모델 `gpt-5.4-mini-2026-03-17`, 정책 `openai-letter-v1`, USD 월5000000 microUSD($5), 호출100000 microUSD($0.10), 출력8000토큰. 입력요금100만토큰당750000 microUSD, 출력4500000 microUSD. 캐시 할인은 계산에 반영하지 않는다. 앱 계산·차단 정책이며 공급자 청구 상한이 아니다.
- POST는 고정 `https://api.openai.com/v1/responses`만 사용한다. 리디렉션·자동 재호출·도구·검색·파일 업로드 없음. `store:false`, `reasoning:{effort:"none"}`, `max_output_tokens:8000`, `text.format:{type:"json_schema",name:"letter_generation",strict:true,schema:...}`. 문항 ID/답변/실제 입력 출처 종류만 구조화 응답으로 요구한다.
- 검토된 텍스트·공고5필드·확인 문항만 신뢰하지 않는 데이터로 분리한다. 없는 경력을 만들지 말고 부족한 정보는 명시하도록 지시한다. 기존 문항별 출력/한도 검증과 사용자 가져오기를 유지한다.
- 실제 요청 JSON UTF-8 바이트 수+2048을 보수적인 입력 토큰 예약량으로 사용한다. 정확한 tokenizer나 청구 보장이 아니므로 실제량이 예약을 넘으면 계산액을 전부 기록하고 해당 월의 다음 요청을 차단한다. 입력/출력 예약 합계가 모델 문맥 또는 호출 예산을 넘으면 HTTP 없이 거절한다. 조용히 자르지 않는다.
- usage 입력/출력 토큰을 먼저 확인하고 정상량이면 계산액을 정산한다. completed·정확 모델·단일 구조화 답변만 후보로 반환한다. 거절/불완전/잘못된 출력도 usage가 확인되면 먼저 정산하고 확정 실패로 남긴다. usage 없음/전송 유실/시간 초과/불분명한 오류는 예약 보류와 OUTCOME_UNKNOWN, 재호출 없음이다. 원문/키/응답은 로그·오류에 넣지 않는다.
- 운영 어댑터는 활성 플래그와 정상적인 비밀키가 모두 있어야 available이다. 기본 비활성. 테스트 전용 생성자만 loopback URI를 받으며 환경변수로 목적지를 바꾸지 않는다. 응답 최대8MiB와 요청 전체 시간 제한을 적용한다.

## 지속 예산 (V17)

새 `generation_budget_month`와 `generation_budget_reservation`은 문서나 편지가 아니라 실제 외부 호출의 예산 수명이다. 기존 테이블에는 월별 공유 예약/사용액을 원자적으로 보관할 곳이 없어 분리한다. V1~V16은 수정하지 않는다.

- 월은 UTC 첫날 DATE PK. 전체 앱/API 키의 공유 한도이며 사용자별로$5를 곱하지 않는다. `spent_micros`/`reserved_micros`와 예외 초과 시 `blocked`를 보관한다. 사용액은 고정 요금의 앱 계산값이며 실제 인보이스가 아니다.
- 예약은 UUID PK, 작업당 UNIQUE, 같은 작업/지원/소유자 복합 FK, 월 FK, 정책/요금/입력 상한/출력 한도/예약액 스냅샷과 RESERVED/HELD/SETTLED 상태, nullable usage/계산액·시각이다. 외부 결과 불명 보류도 월 예약액에 포함한다. 기존 기본 RESTRICT 유지, 자동 해제/리셋/삭제 API 없음.
- reserve는 같은 월 행을 잠가 총 사용+예약+새 예약이$5를 넘지 않게 한다. 상태 DISPATCHED·같은 지원/정책/제공자/모델인 작업만 예약한다. 이미 예약한 작업은 다시 외부 호출하지 않는다. 조회는 월 행이 없으면0을 반환하며 행을 만들지 않는다.
- 어댑터 generate 안에서 요청 직렬화→예산 예약→HTTP 순서를 지킨다. DISPATCHED 뒤 예약 전 중단은 비용 없는 불확실 작업으로 남을 수 있으나 외부 호출하지 않는다. 예약 직후 중단은 예약액을 유지한다. 재시작/월 경계에서 과거 예약을 임의로 돌려주지 않는다.
- settle/hold는 예약 ID·작업 ID를 확인하고 멱등 처리한다. 늦은 usage는 작업 lease가 끝났어도 예산 사실만 정산할 수 있으며 후보를 다시 게시하지 않는다. 원래 예약 월에 기록한다. 실제 계산액이 예약 상한을 초과하면 금액을 줄이지 않고 해당 월을 blocked로 만든다.
- V17은 작업 policy_version의 고정값 CHECK를 길이1~32 정책으로 확장하고 BUDGET_EXCEEDED 실패 코드만 추가한다. 기존 origin/입력/편지/재전송 지문과 과거 행은 유지한다.

## 내부 공통 계약 (application 패키지, SDK/HTTP 타입 없음)

- `GenerationBillingPolicy` record: `version,providerName,modelName,currency,monthlyLimitMicros,perCallLimitMicros,inputRateMicrosPerMillion,outputRateMicrosPerMillion,maxOutputTokens,store,trainingOptIn,dataPolicyUrl,retentionNotice`. `OPENAI` 상수는 위 고정 정책. URL은 공식 your-data, 안내는 기본 비학습/일부 로그 최대30일·예외/별도요금/앱 계산 예산을 구분한다.
- `GenerationBudgetStatus` record: `LocalDate periodStart,long spentMicros,long reservedMicros,long remainingMicros,boolean blocked`。blocked이면 remaining은0으로 표시하며 실제 사용/예약 사실을 줄이지 않는다.
- `GenerationBudgetReservation` record: `UUID id,UUID jobId,long reservedMicros`.
- `GenerationUsage` record: `long inputTokens,long outputTokens` (음수/비정상 범위 거절).
- 입력 포트 `GenerationBudgetOperations`: `status(GenerationBillingPolicy)`, `reserve(UUID jobId,UUID applicationId,GenerationBillingPolicy,long inputTokensUpperBound)`, `settle(GenerationBudgetReservation,GenerationUsage)`, `hold(GenerationBudgetReservation)`; 각각 status/예약/void/void. 서비스→출력 BudgetStore→JDBC로 짧은 트랜잭션을 쓴다. 예외 `GenerationBudgetFailure.LimitExceeded/Exhausted/AlreadyReserved/Unavailable`.
- `GenerationProviderFailure(String code,boolean outcomeKnown)`는 안전한 코드만 갖는 예외. worker는 known이면 FAILED, 아니면 UNKNOWN. 예산 초과는 BUDGET_EXCEEDED, 로컬 호출 한도는 LIMIT_EXCEEDED. 일반 RuntimeException은 기존 UNKNOWN을 유지한다.
- 제공자 포트에 default `policy():GenerationBillingPolicy`(기본 null), default `policyVersion()`(policy가 없으면 기존 letter-generation-v1)을 추가한다. 실제 OpenAI는 고정 정책을 반환하고 테스트 가짜 제공자는 비용 정책 없이 유지할 수 있다. 결과 DTO는 기존 answers만 유지한다. 예산 처리는 어댑터 경계에서 내부 예산 포트를 통해 수행한다.

## API·화면·설정

- capability에 nullable `policy`/`budget`을 추가한다. 키 없이도 선택된 어댑터의 공개 정책과 예산은 보여 줄 수 있으나 available=false와 기존 네 필드 null을 유지한다. 테스트/레거시 정책 없는 제공자는 policy/budget=null. 상태 읽기는 외부 호출·예산 예약을 만들지 않는다.
- 실제 새 요청은 기대 이름+현재 provider.policyVersion과 일치해야 한다. 정책 문자열은 형식만 입력 검증하고 현재 값 비교는 저장 요청 재조회 뒤409로 처리한다. 이전 요청 재조회·기존 문서/후보 가져오기는 키/활성/예산과 독립이다.
- 화면은 USD 월 한도/앱 계산 사용액/예약·보류/남은 예산, 호출 상한·출력 상한·보관/학습 정책을 일반 문장으로 보여 준 뒤 전송 동의를 받는다. BUDGET_EXCEEDED를 구분하고 불완전 후보를 가져오지 않는다. 기존 고정 body와 재동의 초기화는 유지한다. 과거 capability4필드 형식도 읽되 새6필드면 policy/budget을 함께 검증한다.
- `.env.example`/Compose는 `OPENAI_API_KEY`와 `OPENAI_LETTER_GENERATION_ENABLED=false`만 추가한다. 실제 `.env`를 자동으로 바꾸거나 키를 출력/커밋하지 않는다. 운영 endpoint/model/요금은 환경변수로 임의 변경하지 않는다.

## 담당과 검증

예산/코어 담당은 공통 내부 타입·서비스/DB/정책·V17·worker/기존설정(제공자 선택 외)·단위/PG 검사를 맡는다. HTTP 담당은 OpenAI adapter·로컬 HTTP 검사·제공자 Bean 선택/Compose/example만 맡는다. 화면 담당은 capability/실패/비용 표시·Node 검사만 맡는다. 설정 파일 충돌은 통합 담당이 조립한다. 실제 키가 없어 유료 호출은 하지 않고 실제 API 응답이 아닌 로컬 HTTP/가짜 usage·동시성/재시작·UNKNOWN 보류·정산 멱등·과거 데이터 보존을 확인한다.
