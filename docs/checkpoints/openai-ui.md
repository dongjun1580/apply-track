# OpenAI 생성 화면 체크포인트

- 2026-12-27, `/mnt/h/apply-track-openai-ui`. 계약 `docs/openai-letter-integration-contract.md` 기준 화면 담당.
- 브랜치·기존 커밋: 조회하지 않음. git·테스트·빌드·네트워크·브라우저 명령을 실행하지 않았다.
- 이번 범위: `scripts/check-generation-consent-browser.mjs`와 이 체크포인트만. 프론트엔드·백엔드 소스는 바꾸지 않았다. API 키·SDK·`.env`·개인 키트는 다루지 않았다.

## 구현

- capability 가드는 레거시 정확 4필드와 새 정확 6필드를 읽는다. `policy`/`budget`은 함께 있고 함께 null이다. 예산에는 `blocked` boolean이 있다. available이면 version/provider/model이 capability와 일치해야 하고, unavailable이면 기존 네 필드는 null이어도 policy/budget을 가질 수 있다. `blocked`가 false이면 `remainingMicros`는 `max(0, monthly-spent-reserved)`와 같고, true이면 `remainingMicros`는 0이다.
- 실패 코드 `BUDGET_EXCEEDED` 라벨이 있다. 새 생성·재시도 화면은 월 한도·호출당 $0.10·출력 8000토큰, 앱 계산 사용액·예약·보류·남은 예산을 microUSD/1,000,000으로 표시한다. 기본 비학습, 일부 로그 최대 30일, 예외, `store:false`, 공식 정책 URL을 한국어로 안내한다. 청구서·청구 상한 보장은 하지 않는다고 적는다.
- 전송 동의 체크박스는 표시한 비용·보관·제공자·모델 정책에 동의한다는 문구를 쓴다. POST는 기존 `policyVersion`과 `expectedProviderName`/`expectedModelName`을 보낸다. 키 없음은 available=false와 공개 정책을 함께 보여 주는 안내로 구분한다.
- 조회·가져오기는 키·예산으로 막지 않는다. 고정 body 재전송은 예산 차단·제공자 꺼짐에서도 유지하고, 새 요청만 막는다. 기존 reset epoch·고정 body 동작은 유지한다.
- 브라우저 검사 스크립트는 기존 레거시 4필드 동의 흐름 20조건을 그대로 둔다. 그 다음 독립 합성 6필드 capability(`openai-letter-v1` / OpenAI / `gpt-5.4-mini-2026-03-17`, 월 5000000·호출 100000·출력 8000, 사용 200000·예약 100000·남은 4700000 microUSD, `blocked`)로 새 생성·재시도 화면의 비용·보관·동의 문구와 POST 대상 일치를 검사한다. `blocked:true`·남은 예산 0은 새 요청만 막고 정직한 안내를 보여 주며, 고정된 미해결 body는 예산 차단 또는 available=false·기존 필드 null·policy/budget 유지에서도 그대로 재전송한다. 제공자 비활성에서도 공개 조건을 표시하고, 이력 목록과 성공 작업 가져오기는 따로 가능하게 둔다. 모든 API는 localhost 합성 가로채기만 사용한다.

## 변경 파일

- `scripts/check-generation-consent-browser.mjs`
- `docs/checkpoints/openai-ui.md`

이전 화면 구현 파일은 이번 작업에서 수정하지 않았다.

- `frontend/src/lib/letter-generation-response.ts`
- `frontend/src/lib/letter-generation-draft.ts`
- `frontend/src/app/applications/[id]/letter-generations/generation-policy-panel.tsx`
- `frontend/src/app/applications/[id]/letter-generations/generations-screen.tsx`
- `frontend/src/app/applications/[id]/letter-generations/[jobId]/generation-job-screen.tsx`
- `frontend/tests/letter-generation-response.test.mjs`
- `frontend/tests/letter-generation-draft.test.mjs`
- `frontend/tests/letter-generation-proxy.test.mjs`

## 검증

- 브라우저 스크립트에 기존 20조건과 새 비용·차단·고정 재전송·비활성 조회/가져오기 조건을 추가했다.
- 테스트·lint·typecheck·build·브라우저·Git은 실행하지 않았다. **미검증**.
- 실제 키·유료 호출·모델 품질은 확인하지 않았다.

## 실행 중 명령

없음

## 막힌 점

없음

## 다음 행동

통합 담당이 관련 Node 검사와 기존 생성 조회/가져오기 회귀, 그리고 `node scripts/check-generation-consent-browser.mjs`로 기존 20조건과 새 비용·차단·고정 재시도·예산 0 차단·비활성 공개 조건·가져오기 독립을 검증한다.
통합 전달 전 node --check scripts/check-generation-consent-browser.mjs 및 git diff --check 통과. 실제 브라우저/서버 실행은 미실행.

통합 최종 확인: 프론트223개/lint/typecheck/build와 Chrome 합성 API43조건·붙여넣기11조건 통과. 전용 프로필/프로세스 정리 완료. 실제 로그인·모델 호출을 검증한 것은 아니다.
