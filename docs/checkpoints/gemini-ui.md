# Gemini 검토 전송 화면 체크포인트

- 2026-12-27, `/mnt/h/apply-track-gemini-ui`. 계약 `docs/gemini-reviewed-transmission-contract.md` 기준.
- 이번 범위: `scripts/check-generation-consent-browser.mjs`와 이 체크포인트만. 프론트엔드·백엔드·환경·`.env`·개인 키트는 수정하지 않았다.
- 브랜치·기존 커밋: 조회하지 않음. git·테스트·빌드·서버·브라우저·외부 호출 명령을 실행하지 않았다.

## 이전 화면 구현 (유지)

- 생성 요청 가드는 레거시 body를 유지하고, 끝의 nullable `reviewedTransmission`을 읽는다. 값이 있으면 `confirmed: true`, UTF-16 1~60000자, NUL 없음을 검사한다. 직렬화 시 필드가 있을 때만 마지막에 넣는다.
- capability는 기존 4필드·6필드와 새 7필드(`transmissionPolicy` nullable)를 모두 읽는다. 작업 응답은 레거시 키와 마지막 nullable `reviewedTransmissionText`를 허용하고, 목록 요약에는 전송문을 넣지 않는다. 실패 코드 `QUOTA_EXCEEDED` 라벨을 추가했다.
- `requiresReviewedText`일 때만 전송 글 편집과 개인정보 확인을 필수로 한다. 새 생성은 기존 인증된 추출 미리보기 API로 선택한 두 읽기 결과의 전체 페이지를 받아 이력서·자기소개서·회사·모집명·공고 본문·자격 요건·번호 문항을 화면 메모리에서 구성한다. 파일명·문서 번호는 넣지 않는다.
- 이메일·한국 전화번호·주민등록번호는 정규식 가림 제안만 하고, 이름·경력 맥락·기밀·비밀값은 직접 확인하라고 안내한다. 원문/편집문은 localStorage·로그에 쓰지 않는다.
- 선택·revision·정책·전송 글이 바뀌면 최종 확인을 초기화한다. 응답이 불명확하면 고정 body/requestId를 유지한다. 재시도는 저장된 `reviewedTransmissionText`를 보여 주고 다시 확인받으며, 값이 없으면 원문을 자동으로 넣지 않고 직접 작성 또는 새 생성 흐름을 요구한다.
- 무료 정책 안내는 제품 개선·사람 검토, 개인정보·민감·기밀 제출 금지, 무료 계정 필요, 유료 자동 전환 없음을 표시한다. `GENERATION_PRIVACY_REVIEW_REQUIRED`는 일치값을 보여 주지 않는다.
- 레거시 4/6필드 capability와 검토 전송문 없는 요청·응답 동작은 유지한다.

## 이번 브라우저 검사 초안

- 기존 합성 동의 43조건의 이름·순서는 그대로 둔다. 그 뒤에 독립 7필드 Gemini capability를 추가했다. fixture는 `available: true`, `policyVersion`/`transmissionPolicy.version` `gemini-free-v1`, 제공자 `Google Gemini`, 모델 `gemini-3.5-flash-lite`, `policy: null`, `budget: null`, `requiresReviewedText: true`다.
- `isExtractionPreview`는 정확한 미리보기 키, 요청과 같은 `page`/`size`, `size` 1~50, `completeness: "UNVERIFIED"`, 성공 경고 두 개, 조각 `position === page * size + index + 1`을 요구한다. 화면은 `size=50`으로 요청하므로 페이지당 3조각 fixture는 2페이지부터 위치 가드에 걸린다. 합성 미리보기는 이력서·자기소개서 각각 51조각·2페이지로 구성하고, 추출 `charCount`는 이어 붙인 본문 길이와 맞춘다.
- 첫 이력서 조각에 합성 이메일 `synthetic.gemini@example.test`, 한국 전화번호 `010-9876-5432`, 주민등록번호 `910203-2345678`을 넣었다. 각 문서 마지막 조각으로 전체 페이지 결합을 확인한다. 전송 글 textarea에서 파일명·문서 제목·문서/버전/파일/추출 ID가 빠졌는지 본다.
- 화면은 `#reviewed-transmission-text`와 `#reviewed-transmission-privacy-ack`를 쓰며, 선택만으로 전체 미리보기를 자동 구성한다. 준비 버튼은 없다. 가림 제안 표시·적용, 수동 편집 뒤 최종 확인 초기화, 편집문 그대로 POST하고 원래 개인정보가 body에 없는지, 응답 불명 시 고정 body/requestId 재전송을 검사한다.
- 실패 작업 재시도는 저장된 편집 전송문을 보여 주고 확인을 다시 받는다. 저장 전송문이 없는 레거시 작업은 원문을 채우거나 미리보기를 다시 읽지 않으며, 빈 글로는 POST하지 않는다.
- 7필드에서 `transmissionPolicy: null`이면 기존 4/6필드처럼 검토 전송문 없이 생성 POST가 나가는지 확인한다. 모든 API는 localhost 합성 가로채기만 사용한다.

## 코드 대조에서 본 화면

- 프론트엔드는 이번 범위에서 수정하지 않았다. 브라우저를 실행하지 않아 런타임 버그로 단정한 항목은 없다.
- 재시도 화면의 `새 요청으로 다시 생성` 버튼은 전송문 준비와 개인정보 확인만으로 활성 여부를 정하고, 완전성·전송 동의는 클릭 처리에서 검사한다. 저장 전송문이 없으면 글이 비어 버튼이 비활성이다. 실행 검증 때 이 경로를 함께 본다.
- 새 생성 화면은 읽기 결과를 바꾸면 이전 전송 글을 새 구성이 끝날 때까지 바로 비우지 않는다. 검사 스크립트는 선택한 추출의 2페이지 요청과 구성 완료 문구를 기다린다.

## 변경 파일

- `scripts/check-generation-consent-browser.mjs`
- `docs/checkpoints/gemini-ui.md`

이전 화면 구현 파일은 이번 작업에서 수정하지 않았다.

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

## 검증

- 브라우저 검사 스크립트에 기존 43조건과 Gemini 7필드·미리보기·가림·고정 재시도·저장 전송문·레거시 재시도·7필드 null 호환 조건을 넣었다.
- 테스트·lint·typecheck·build·브라우저·Git은 실행하지 않았다. **미검증**.
- 실제 키·Gemini 호출·모델 품질·로그인 브라우저 조작은 확인하지 않았다.

## 실행 중 명령

없음

## 막힌 점

없음. 미리보기 가드 때문에 페이지당 3조각 fixture는 쓰지 않고 51조각·2페이지로 맞췄다.

## 다음 행동

통합 담당이 관련 Node 검사와 lint/typecheck/build 이후 `node scripts/check-generation-consent-browser.mjs`로 기존 43조건과 새 Gemini 검토 전송 조건을 검증한다. 커밋하지 않았다.
