# Gemini 검토 전송 화면 체크포인트

- 2026-12-27, `/mnt/h/apply-track-gemini-ui`. 계약 `docs/gemini-reviewed-transmission-contract.md` 기준 화면 담당.
- 브랜치·기존 커밋: 조회하지 않음. git·테스트·빌드·서버·외부 호출 명령을 실행하지 않았다.
- 소유 범위: `frontend/**`와 이 체크포인트만. 백엔드·환경·스크립트·`.env`·개인 키트는 다루지 않았다.

## 구현

- 생성 요청 가드는 레거시 body를 유지하고, 끝의 nullable `reviewedTransmission`을 읽는다. 값이 있으면 `confirmed: true`, UTF-16 1~60000자, NUL 없음을 검사한다. 직렬화 시 필드가 있을 때만 마지막에 넣는다.
- capability는 기존 4필드·6필드와 새 7필드(`transmissionPolicy` nullable)를 모두 읽는다. 작업 응답은 레거시 키와 마지막 nullable `reviewedTransmissionText`를 허용하고, 목록 요약에는 전송문을 넣지 않는다. 실패 코드 `QUOTA_EXCEEDED` 라벨을 추가했다.
- `requiresReviewedText`일 때만 전송 글 편집과 개인정보 확인을 필수로 한다. 새 생성은 기존 인증된 추출 미리보기 API로 선택한 두 읽기 결과의 전체 페이지를 받아 이력서·자기소개서·회사·모집명·공고 본문·자격 요건·번호 문항을 화면 메모리에서 구성한다. 파일명·문서 번호는 넣지 않는다.
- 이메일·한국 전화번호·주민등록번호는 정규식 가림 제안만 하고, 이름·경력 맥락·기밀·비밀값은 직접 확인하라고 안내한다. 원문/편집문은 localStorage·로그에 쓰지 않는다.
- 선택·revision·정책·전송 글이 바뀌면 최종 확인을 초기화한다. 응답이 불명확하면 고정 body/requestId를 유지한다. 재시도는 저장된 `reviewedTransmissionText`를 보여 주고 다시 확인받으며, 값이 없으면 원문을 자동으로 넣지 않고 직접 작성 또는 새 생성 흐름을 요구한다.
- 무료 정책 안내는 제품 개선·사람 검토, 개인정보·민감·기밀 제출 금지, 무료 계정 필요, 유료 자동 전환 없음을 표시한다. `GENERATION_PRIVACY_REVIEW_REQUIRED`는 일치값을 보여 주지 않는다.
- 레거시 4/6필드 capability와 검토 전송문 없는 요청·응답 동작은 유지한다.

## 변경 파일

- `frontend/src/lib/letter-generation-request.ts`
- `frontend/src/lib/letter-generation-response.ts`
- `frontend/src/lib/letter-generation-draft.ts`
- `frontend/src/lib/letter-generation-transmission.ts`
- `frontend/src/app/applications/[id]/letter-generations/generation-policy-panel.tsx`
- `frontend/src/app/applications/[id]/letter-generations/reviewed-transmission-panel.tsx`
- `frontend/src/app/applications/[id]/letter-generations/generations-screen.tsx`
- `frontend/src/app/applications/[id]/letter-generations/[jobId]/generation-job-screen.tsx`
- `frontend/tests/letter-generation-request.test.mjs`
- `frontend/tests/letter-generation-response.test.mjs`
- `frontend/tests/letter-generation-draft.test.mjs`
- `frontend/tests/letter-generation-proxy.test.mjs`
- `frontend/tests/letter-generation-transmission.test.mjs`
- `docs/checkpoints/gemini-ui.md`

## 검증

- 순수 헬퍼·가드 Node 검사 파일을 추가·보완했다. 레거시 body, 7필드 capability, 전송문 구성, 가림 제안, 미리보기 페이지 결합, 저장 전송문 없는 재시도 seed를 다룬다.
- 테스트·lint·typecheck·build·브라우저·Git은 실행하지 않았다. **미검증**.
- 실제 키·Gemini 호출·모델 품질·로그인 브라우저 조작은 확인하지 않았다.

## 실행 중 명령

없음

## 막힌 점

없음. 현재 워크스페이스 백엔드 JSON은 아직 4/6필드·검토 전송문 없는 작업 응답이다. 화면은 계약의 새 필드가 오면 읽도록 맞춰 두었다.

## 다음 행동

통합 담당이 관련 Node 검사와 lint/typecheck/build, 이후 합성 브라우저 흐름을 검증한다. 백엔드 capability 7필드와 작업 `reviewedTransmissionText`가 연결된 뒤 실제 화면 결합을 확인한다. 커밋하지 않았다.
