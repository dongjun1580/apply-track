# OpenAI 생성 화면 체크포인트

- 2026-12-27, `/mnt/h/apply-track-openai-ui`. 계약 `docs/openai-letter-integration-contract.md` 기준 화면 담당.
- 브랜치·기존 커밋: 조회하지 않음. git·테스트·빌드·네트워크 명령을 실행하지 않았다.
- 소유 범위: 프론트엔드와 이 체크포인트만. 백엔드·의존성·API 키·SDK·`.env`·개인 키트는 다루지 않았다.

## 구현

- capability 가드를 레거시 정확 4필드와 새 정확 6필드로 확장했다. `policy`/`budget`은 함께 있고 함께 null이다. 정책·예산 필드명은 계약 record와 같다. 금액·요율은 안전한 0 이상 정수, 통화는 USD, 기간은 UTC 월 첫날 ISO 날짜다. available이면 version/provider/model이 capability와 일치해야 하고, unavailable이면 기존 네 필드는 null이어도 policy/budget을 가질 수 있다. `remainingMicros`는 `max(0, monthly-spent-reserved)`와 같아야 한다.
- 실패 코드 `BUDGET_EXCEEDED` 라벨을 추가했다. 새 생성·재시도 화면은 월 한도·호출당 $0.10·출력 8000토큰, 앱 계산 사용액·예약·보류·남은 예산을 microUSD/1,000,000으로 표시한다. 기본 비학습, 일부 로그 최대 30일, 예외, `store:false`, 공식 정책 URL을 한국어로 안내한다. 청구서·청구 상한 보장은 하지 않는다고 적는다.
- 전송 동의 체크박스는 표시한 비용·보관·제공자·모델 정책에 동의한다는 문구를 쓴다. POST 필드는 기존 `policyVersion`만 유지한다. 키 없음은 available=false와 공개 정책을 함께 보여 주는 안내로 구분한다.
- 조회·가져오기는 키·예산으로 막지 않는다. 고정 body 재전송은 예산 0·제공자 꺼짐에서도 유지하고, 새 요청만 막는다. 기존 reset epoch·고정 body 동작은 유지한다.

## 변경 파일

- `frontend/src/lib/letter-generation-response.ts`
- `frontend/src/lib/letter-generation-draft.ts`
- `frontend/src/app/applications/[id]/letter-generations/generation-policy-panel.tsx`
- `frontend/src/app/applications/[id]/letter-generations/generations-screen.tsx`
- `frontend/src/app/applications/[id]/letter-generations/[jobId]/generation-job-screen.tsx`
- `frontend/tests/letter-generation-response.test.mjs`
- `frontend/tests/letter-generation-draft.test.mjs`
- `frontend/tests/letter-generation-proxy.test.mjs`
- `docs/checkpoints/openai-ui.md`

## 검증

- Node 검사 파일을 추가·보완했다. 레거시/새 capability, 잘못된 형식, 이름·잔액 일치, UTC 월 첫날, 금액 표시, 실패 라벨, 키 없는 공개 정책, 예산 0에서 고정 재전송을 다룬다.
- 테스트·lint·typecheck·build·브라우저·Git은 실행하지 않았다. **미검증**.
- 실제 키·유료 호출·모델 품질은 확인하지 않았다.

## 실행 중 명령

없음

## 막힌 점

없음

## 다음 행동

통합 담당이 관련 Node 검사와 기존 생성 조회/가져오기 회귀, 필요 시 브라우저에서 비용 표시·재동의·고정 재시도·예산 0 차단을 검증한다.
통합 계약 변경 blocked:boolean 반영: 차단 시 remaining=0 검증, 두 화면 공통 안내. 실행 검증은 통합 담당 예정.
