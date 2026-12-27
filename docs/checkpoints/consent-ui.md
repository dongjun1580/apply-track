# 생성 동의 결합 화면 체크포인트

- 2026-12-27, `/mnt/h/apply-track-consent-ui`. 계약 `docs/generation-consent-binding-contract.md` 기준 화면 담당.
- 브랜치·기존 커밋: 조회하지 않음. git·테스트·빌드·네트워크 명령을 실행하지 않았다.
- 소유 범위: 프론트엔드와 이 체크포인트만. 백엔드·의존성·API 키·SDK·`.env`·개인 키트는 다루지 않았다.

## 구현

- POST 생성 요청 가드에 `expectedProviderName`/`expectedModelName`을 추가했다. 두 필드가 모두 없는 이전 body만 레거시로 허용하고, exact keys를 유지한다. 이름은 trim 일치, UTF-16 길이 1~64, C0/C1·DEL 제어문자 없음을 검사한다. 한쪽만 있음·null·빈 값·잘못된 타입은 거부한다. 직렬화 시 이름이 있으면 그대로 포함한다.
- BFF 생성 중계는 같은 가드를 쓰므로 레거시 재조회 body와 새 이름 포함 body를 모두 통과시키고, 부분 이름·null은 400으로 막는다. capability/목록/단건/가져오기 조회 가드와 가져오기 요청은 바꾸지 않았다.
- 목록 새 생성과 상세 실패/결과불명 재시도는 현재 capability의 제공자·모델을 표시한 뒤 동의받고, 표시한 현재 이름을 POST에 넣는다. 이전 작업에 저장된 이름은 현재 전송 대상으로 쓰지 않는다.
- 미해결 생성 시도의 직렬화 body/키는 제공자 변경·비활성·지원 상태 변화 뒤에도 재시도에서 바꾸지 않는다.
- 409 `GENERATION_POLICY_CHANGED`는 작업이 만들어지지 않은 확정 거절로 분류한다. 고정 시도와 전송 동의·미완료 출처 확인·중복 비용 확인을 지우고 capability를 null로 둔다. 문서/읽기 결과 선택과 다른 입력은 유지한다. 새 요청은 명시적 capability 재조회 전까지 막고, 재조회는 abort/epoch로 늦은 응답을 무시한다.

## 변경 파일

- `frontend/src/lib/letter-generation-request.ts`
- `frontend/src/lib/letter-generation-draft.ts`
- `frontend/src/app/applications/[id]/letter-generations/generations-screen.tsx`
- `frontend/src/app/applications/[id]/letter-generations/[jobId]/generation-job-screen.tsx`
- `frontend/tests/letter-generation-request.test.mjs`
- `frontend/tests/letter-generation-draft.test.mjs`
- `frontend/tests/letter-generation-proxy.test.mjs`
- `docs/checkpoints/consent-ui.md`

## 검증

- Node 검사 파일을 추가·보완했다. 레거시/새 body, null, 부분 필드, 제어문자, 길이, 고정 body 유지, 정책 변경 분류를 다룬다.
- 테스트·lint·typecheck·build·브라우저·Git은 실행하지 않았다. **미검증**.
- 실제 제공자·SDK·외부 전송·비용은 없다.

## 실행 중 명령

없음

## 막힌 점

없음

## 다음 행동

통합 담당이 관련 Node 검사와 기존 생성 조회/가져오기 회귀, 필요 시 브라우저에서 재동의·고정 재시도·정책 변경 흐름을 검증한다.
