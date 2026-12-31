# Checkpoint: integration

## 2026-12-30 지원 서류 선택 UX 개선 완료

- 통합 브랜치 `feat/source-picker-ux-integration`, 검증 커밋 `3a2bc2d` push 완료. 초안 PR https://github.com/dongjun1580/apply-track/pull/32 (base fix/extraction-readability-integration).

- 사용자가 기본 문서 선택 화면의 버전 용어/반복 표시가 불편하다고 보고했다. 선택된 파일 화면은 사용자 첨부로 확인했으나 저장/새로고침 완료까지 추가 확정하지 않는다.
- Cursor 분리 worktree `H:/apply-track-source-picker-ux`/`feat/source-picker-ux`에 화면·페이지·범위 한정 CSS만 배정했다. 개인 파일명/본문/스크린샷·비밀 설정은 전달하지 않았다. 통합 담당은 기존 exact-version 선택/저장 실패 재시도/숨김·읽기 전용 계약을 검사한다.
- Cursor 실제 모델 Grok 4.7 256K High 초안을 통합 검토했다. 파일명 중심 요약·저장 전/저장됨 구분, 최신 파일 명시적 원클릭 선택, 이전 파일 보조 메뉴·가벼운 행/간격/모바일 줄바꿈을 구현했다. 등록본 번호는 보조 정보로 표시하고 반복 안내를 줄였다. 없는 분류에는 등록 링크를 제공한다. 기존 exact documentVersionId/helper를 재사용하고 자동 선택/저장·API/DB 변경은 없다.
- 프론트 전체234개(실패/취소/스킵0), lint/typecheck/build PASS. 임시 합성 Chrome 검사에서 명시적 최신 선택/자동 쓰기0·400 뒤 선택 보존/정확 본문 재시도·이전 파일 선택/저장/새로고침·숨긴 선택 유지/제출 후 읽기 전용·375px 가로 넘침 없음·예상 밖 API0 PASS/종료0. 최초 임시 검사가 '선택 해제'를 잘못 클릭한 도구 선택자 오류를 history-item 범위로 고쳤다. 해당 테스트 전용 브라우저/프로필을 정리한 뒤 재검증했으며 사용자 Chrome은 조작하지 않았다.
- backend/db를 유지하고 프론트만 빌드 후 재시작, 최종3서비스healthy. 사용자 UI 확인용으로 서비스를 켜 둔다. 테스트 Chrome/프로필 없음, 볼륨/worktree 보존. 로그 `.local/source-picker-{frontend,browser}.log`, 임시 검사 `.local/check-source-picker.mjs`는 Git 제외. 실제 개인 파일/서버 선택 변경 없이 합성 API로 확인했다. 백엔드378개는 변경이 없어 재실행하지 않았다.

## 2026-12-30 가독성 사용자 확인·기본 문서 연결로 진행

- 사용자 '제대로 보여' 응답으로 실제 화면 표시 개선을 확인했다. 코드 변경/테스트 재실행 없음. 다음은 테스트 공고의 기본 문서 선택 화면에서 등록된 특정 버전을 연결·저장·재조회하는 사용자 검증이며 아직 완료로 기록하지 않는다.

## 2026-12-30 추출 미리보기 가독성 개선 완료

- 통합 브랜치 `fix/extraction-readability-integration`, 검증 커밋 `66763f8` push 완료. 초안 PR https://github.com/dongjun1580/apply-track/pull/31 (base feature/paste-first-posting-integration).

- 사용자 실제 PDF 추출 화면의 불규칙한 공백/줄 간격을 보고했다. 개인 문서/원문은 Cursor에 전달하지 않고 분리 worktree `H:/apply-track-extraction-readability`/`fix/extraction-readability`에서 화면 코드1파일만 배정했다.
- 기본 읽기 편한 보기는 CSS pre-line으로 연속 공백을 접고 줄바꿈은 유지, 추출 원문은 기존 pre-wrap으로 전환한다. item.text/서버 추출/검토/AI 입력/저장은 바꾸지 않는 표시 개선이다. 통합 담당은 합성 글로 실제 DOM textContent 보존/모드 스타일·변경 API0건과 프론트 검증을 확인한다.
- Cursor 실제 모델 Grok 4.7 256K High 초안을 통합 검토했다. 글꼴 shorthand가 줄 높이를 초기화할 수 있어 fontFamily만 상속하도록 보완했다. 기본 pre-line/lineHeight1.65, 원문 pre-wrap, aria-pressed 모드 전환이며 동일 item.text를 사용한다.
- 프론트 전체234개(실패/취소/스킵0) 통과 후 스타일 상속 보완에 대해 최종 lint/typecheck/build PASS. 임시 합성 브라우저 검사에서 기본 pre-line/실제 줄 높이1.65·두 모드 textContent 정확 일치·선택 접근성/복귀·변경 API0건/오류0건 PASS/종료0. 기존 백엔드378개는 변경이 없어 재실행하지 않았다. 임시 검사는 ignored `.local/check-readability.mjs`이며 개인 파일을 읽거나 전송하지 않았다.
- backend/db를 유지한 채 빌드 동안 프론트만 중단·재시작했고 최종3서비스healthy다. 사용자 화면 확인을 위해 서비스를 켜 두었다. 테스트 Chrome/프로필은 정리했다. 로그 `.local/extraction-readability-{frontend,frontend-final,browser}.log`. 추출된 글의 누락된 띄어쓰기나 읽기 순서를 복원하는 변경은 아니며 원본 대조 안내는 유지한다.

## 2026-12-30 실제 Google 로그인·지원 저장·재로그인 보존 확인 완료

- 사용자 브라우저에서 테스트 공고 준비 중 저장 후 상세의 회사·제목·마감·본문·자격 요건을 확인했다. 사용자가 로그아웃→같은 계정 재로그인 후 목록의 같은 공고 표시를 보고했고 첨부 목록으로 확인했다. 합성 API 검사와 구분되는 실제 계정 첫 저장/재조회 증거다.
- 새로고침 단독 동작·로그아웃 중 접근 차단·타 계정 격리·실제 파일/문항/자기소개서/제출본은 추가 검증 완료로 간주하지 않는다. 사용자 테스트 공고를 삭제하지 않는다. 코드 변경/전체 테스트 재실행 없음. 다음은 기본 서류 파일 등록·버전 재조회와 지원 준비 연결의 실제 계정 검증이다. 이어지는 사용자 검증을 위해 서비스를 계속 켜 둔다.

## 2026-12-30 실제 Google 로그인 사용자 확인 완료

- 사용자가 로그인 성공을 알렸고 첨부된 공고 등록 화면에서 로그인 표시 이름/로그아웃 버튼을 확인했다. 실제 Google 로그인 후 앱 복귀·세션 표시를 사용자 보고와 화면으로 확인했다. 계정 이름은 기록에 복사하지 않는다.
- 다음은 개인정보 없는 합성 공고 붙여넣기/후보 확인/준비 중 저장→상세 새로고침/목록 재조회→로그아웃/같은 계정 재로그인 후 보존 확인이다. 이 단계는 아직 미검증이며 로그인 완료와 구분한다. 기존 서비스를 검증용으로 켜 둔다. 코드 변경·테스트 재실행 없음.

## 2026-12-30 Google OAuth 설정·인증 이동 검사 통과 — 본인 로그인 대기

- 사용자가 로컬 `.env` 저장을 알렸다. 설정 유무만 검사해 ID/Secret 모두true, Client ID 접미사 형식·로컬 redirect 일치true를 확인했다. 원문 출력/외부 도구 전달/변경 없음. `.env` Git 제외 유지.
- 기존 Compose up --wait 종료0, backend/frontend/db healthy. 기존 `check-google-login.ps1` 종료0 PASS: 로그인 설정 인식, Google HTTPS 인증 이동302, 로컬 redirect 일치·code flow, openid/email/profile 외 권한 없음, client_id/state 존재를 값 없이 확인했다. 실제 계정 로그인/동의/callback/지원 저장은 아직 미검증이다.
- 사용자 브라우저 로그인에 필요한 서버를 준비하는 순차 작업이며 코드 변경/별도 Cursor 배정/전체 테스트 재실행은 하지 않는다. 무료 Gemini 플래그는 변경하지 않는다.
- 사용자가 바로 로그인하도록 프로젝트3서비스를 의도적으로 켜 두었다. 무인 테스트 종료 상태와 구분한다. 다음은 http://localhost:3000/applications/new 에서 본인 Google 로그인→돌아온 화면의 표시 이름 확인→합성 지원 저장/재조회/로그아웃이다. 비밀번호·코드·callback 전체 URL/토큰은 채팅으로 받지 않는다. 완료/중단 후 기존 compose stop으로 정리한다.

## 2026-12-30 실제 Google 로그인 연결 준비 점검 — 설정 대기

- 로컬 `.env`와 현재 프로세스의 GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET 설정 여부만 검사해 모두false를 확인했다. 값은 출력/변경하지 않았고 `.env` Git 제외를 확인했다. 프로젝트 실행 컨테이너는 없다.
- 기존 compose/예제/연결 가이드/`check-google-login.ps1` 계약을 대조했다. 실제 계정 프로젝트/웹 OAuth 클라이언트 발급과 본인 로그인은 사용자가 해야 한다. 로컬 두 값 설정 안내/완료 여부 질문을 보냈고 답변 대기다. Gemini 키와는 별개이며 사람인 승인도 필요 없다.
- Google 공식 OIDC/웹 서버 OAuth 문서를 읽어 웹 클라이언트/redirect URI 절차를 확인했다. 실제 로그인/동의/callback/DB 저장 검증은 하지 않았다. 키 없는 상태에서 컨테이너나 기존234/378개 테스트를 불필요하게 재실행하지 않았다. 코드 변경과 Cursor 작업 배정 없음.
- 다음: 사용자 로컬 설정 후 비밀값 출력 없이 설정 유무 재확인→기존 Compose 실행/연결 검사→사용자 본인 브라우저 로그인→합성 지원 저장/재조회/로그아웃 검증. 검증 완료로 기록하지 않는다.

## 2026-12-30 사람인 미승인 독립 공고 등록 흐름 완료

- 통합 브랜치 `feature/paste-first-posting-integration`, 검증 커밋 `9ef7b88` push 완료. 초안 PR https://github.com/dongjun1580/apply-track/pull/30 (base test/progress-planning-browser-integration). 다음은 이 브랜치와 최신 인수인계에서 재개한다.

- 사용자 확인: 사람인 API 사용이 불가능할 가능성을 고려하고 붙여넣기/직접 입력 중심으로 다음 작업 진행을 요청했다. 승인 대기를 발급 중단으로 단정하지 않으며 기존 자동 조회는 선택 기능으로 남긴다.
- Cursor 분리 worktree `H:/apply-track-paste-first`/`feature/paste-first-posting`에서 화면 두 파일 초안을 회수했다. 실제 모델 Grok 4.7 256K High 확인. 통합 담당은 붙여넣기 브라우저 검사에 기본 순서/주소 선택/자동 조회 실패 뒤 입력·참고 URL 유지/붙여넣기 복귀를 추가한다.
- API/DB/파서/요청 키/로그인 계약은 유지했다. 프론트 전체234개(실패/취소/스킵0), lint/typecheck/build PASS. Chrome 기존11+추가3=14조건 PASS/FAIL0/종료0. 기본 붙여넣기 순서·선택 URL·접힌 자동 가져오기, 주소 없는 후보 확인·반영, 합성503 실패 뒤 필드/본문 보존·붙여넣기 복귀/참고 주소 보존을 확인했다. 저장은 계속 로그인 필요하며 실제 Google/사람인/Gemini 호출·지원 쓰기는 없다.
- 최초 검증은 Docker 엔진 중단으로 실행하지 못했다. 기존 Docker Desktop을 시작한 후 같은 컨테이너 환경에서 검증했다. 새 설치/버전 변경 없음. 테스트 후 프로젝트 프론트 컨테이너 중단, 전용 Chrome/프로필 없음, 볼륨/worktree 보존. 백엔드 변경이 없어 기존378개는 재실행하지 않았다.
- 로그 `.local/paste-first-frontend.log`, `.local/paste-first-browser.log`. 서비스 흐름·붙여넣기 계약·검증·시연 문서·인수인계 갱신. 실제 계정/DB를 잇는 전체 시연과 Gmail은 남아 있으며 무료 Gemini 프로젝트 확인 대기는 유지한다.

## 2026-12-28 전형·일정/할 일 브라우저 검증 완료 (F05 일부)

- 통합 브랜치 `test/progress-planning-browser-integration`, 검증 커밋 `97279b6` push 완료. 초안 PR https://github.com/dongjun1580/apply-track/pull/29 (base test/submission-browser-integration). 다음 재개 시 이 브랜치와 시연 범위를 먼저 확인한다.

- 두 독립 Cursor 작업을 병렬 실행: `H:/apply-track-progress-browser`/`test/progress-browser`의 신규 전형 스크립트, `H:/apply-track-planning-browser`/`test/planning-browser`의 신규 일정/할 일 스크립트. 통합 담당은 기존 계약·상태/revision 분리·한국 시각·실패 후 입력 보존을 대조하고 최종 실행과 시연 범위 문서를 맡는다.
- 합성 API만 사용해 모든 업무 요청을 가로채며 실제 DB·Google·메일·AI·사이트 제출은 사용하지 않는다. 제품 코드·의존성 변경은 계획하지 않는다. 프론트 컨테이너만 시작, 종료 시 정리한다.
- 두 Cursor 실행의 실제 모델 Grok 4.7 256K High 확인. 초안 회수 후 통합 검토·실행했다. `check-progress-browser.mjs`14조건, `check-planning-browser.mjs`14조건 각각 PASS/FAIL0/종료0. 예상 밖 API와 미처리 요청 최종0건.
- 전형: 준비 중 읽기 전용, 제출 후 생성/개별 합격·전체 최종 합격 독립, 빈 제목 차단,400 뒤 입력/revision 보존·정확 재시도,전체 저장 중 미저장 전형 제목 보존,숨김 취소/확인·재조회,잘못된 URL 차단. 합성 변경6회 중 의도한 실패1회.
- 일정/할 일: 준비 중 할 일 등록·완료/일정 차단,제출 후 한국 시각 일정 등록·완료,다른 할 일의 미저장 메모 보존,400 뒤 메모/revision 보존·정확 재시도,할 일 숨김 취소/확인과 일정 유지·재조회,잘못된 URL 차단. 합성 변경7회 중 의도한 실패1회.
- 최초 초안은 화면 검사12개씩 통과했지만 종료 시 조회 처리가 남아 종료1이었다. 통합 담당이 요청 대기 종료를 확인한 뒤 브라우저 종료 상태로 전환하고, 늦게 들어온 조회는 재개하지 않고 브라우저 종료 시 폐기하도록 보완했다. 종료 중 변경 요청은 계속 실패하며 테스트 실행 중 취소는 기존 Chrome 이벤트 일치만 인정한다. 보완 및 추가2조건씩 검증 후 최종 정상 종료를 확인했다.
- 두 스크립트 `node --check`/`--help` PASS, 외부 URL 각각 종료1 거절. 제품/의존성 변경 없어 기존234개/378개·빌드는 재실행하지 않았다. `docs/demo-validation.md`에 합성 검사별 결과와 실제 Google/사람인/Gemini/Gmail·DB/파일 전체 시연 미완료 범위를 정리했다.
- 프로젝트 컨테이너 중단·전용 Chrome/프로필 없음, 볼륨/worktree 보존. 최종 로그 `.local/{progress,planning}-browser-final.log`. 실제 외부 API/DB 쓰기/사이트 제출 없음. 무료 Gemini 프로젝트 확인 대기 유지. F05 전체 완료가 아니다.

## 2026-12-28 제출 확인·제출본 연결/열람 브라우저 검증 완료 (F05 일부)

- 통합 브랜치 `test/submission-browser-integration`, 검증 커밋 `d7f5c1d` push 완료. 초안 PR https://github.com/dongjun1580/apply-track/pull/28 (base test/letter-workflow-browser-integration). 다음 재개 시 이 브랜치를 먼저 확인한다.

- Cursor에 분리 worktree `H:/apply-track-submission-browser`/`test/submission-browser`의 신규 스크립트만 배정했다. 통합 담당은 지원 완료 날짜/직접 제출 확인, 옛 문서 버전 고정, 확정 자기소개서 참조 계약을 대조한다.
- 모든 API는 합성 구현으로 가로채고 실제 채용 사이트 제출·Google 로그인·파일 업로드/다운로드·DB 쓰기·AI 호출은 하지 않는다. 이력서 최신 버전과 다른 옛 버전, 확정/미확정 자기소개서를 구분해 검증한다. 제품 코드·의존성 변경은 계획하지 않는다.
- 실제 Cursor 실행 메타데이터 Grok 4.7 256K High 확인. `scripts/check-submission-browser.mjs` 초안을 검토한 후 통합 담당이 현재/제출 당시 공고를 다른 값으로 구분하고 제출 버전 변경 시 확인 초기화·확정본 실제 사용 체크·미래일 input validity 검사를 보강했다. 보강 도중 누락한 TODAY 상수를 수정한 뒤 최종 Chrome16조건 PASS/FAIL0.
- 준비 중 제출본 보관 차단, 제출 체크/미래일 차단, 정확한 제출 POST/revision·지원 완료, 제출 당시 공고 별도 표시, v1 선택/400 실패 유지/같은 요청 키 재시도·v2 최신과 분리·재조회 복원, DRAFT 제외·확정본 배타 참조·읽기 전용 상세·두 역할 재조회 보존을 확인했다. 합성 변경4회(성공3+의도한 실패1) 외 API/변경0건. 입증된 취소 조회1건은 별도 출력했다.
- `node --check`·`--help` PASS, 외부 URL은 종료1 거절. 다운로드는 정확한 기존 파일 href만 확인했고 실행하지 않았다. 실제 Google·DB 영속·파일 바이너리·채용 사이트 제출·AI 검증은 범위 밖이다. 제품/의존성 변경 없음으로 기존 프론트234개/백엔드378개·빌드는 재실행하지 않았다.
- 종료 시 프로젝트 컨테이너 중단·전용 Chrome/프로필 없음, 볼륨/worktree 보존. 로그 `.local/submission-browser-final.log`. 무료 Gemini 프로젝트 확인 대기는 유지하며 실제 생성 호출·설정 변경 없음. F05 전체 완료가 아니다.

## 2026-12-28 문항·직접 초안·확정/복사 브라우저 검증 완료 (F05 일부)

- 통합 브랜치 `test/letter-workflow-browser-integration`, 검증 커밋 `bc90c74` push 완료. 초안 PR https://github.com/dongjun1580/apply-track/pull/27 (base test/application-list-browser-integration). 다음 재개 시 이 브랜치를 먼저 확인한다.

- 분리 worktree `H:/apply-track-letter-browser`, 브랜치 `test/letter-workflow-browser`에서 Cursor에 신규 검증 스크립트만 배정했다. 통합 담당은 준비·직접 초안·확정 계약과 화면을 대조한다. 제품 코드·API·DB·의존성 변경은 계획하지 않는다.
- 합성 API의 문항 확인 저장→직접 초안 만들기→답변 중간 저장→검토 두 확인→확정→문항/전체 복사와 실패 시 직접 복사 안내를 연결한다. 클립보드는 브라우저 내 가짜 구현을 사용해 실제 OS 클립보드를 바꾸지 않는다. 지원은 PREPARING으로 유지하고 실제 제출·AI 호출은 하지 않는다.
- 실제 Cursor 실행 메타데이터 Grok 4.7 256K High 확인, 초안 회수 후 통합 검토. 신규 `scripts/check-letter-workflow-browser.mjs` Chrome19조건 PASS/FAIL0. 문항 확인 전 생성 차단·문항 PUT/준비 revision·직접 초안 POST/화면 이동·답변 PUT/중간 저장·새로고침 복원·400 뒤 입력 보존·두 확인/편집 초기화·빈 답변/초과 차단·확정 후 읽기 전용/PREPARING 유지·정확한 전체/문항 복사·실패 시 읽기 전용 대체 글·확정본 새로고침·예상한 변경 요청5개만 발생함을 확인했다.
- 최초 검사에서 취소된 읽기 응답의 Invalid InterceptionId를 오류로 집계했다. Chrome Network.loadingFailed의 canceled=true와 일치한 요청 ID가 있는 GET/HEAD만 취소로 구분했다. 변경 요청과 입증되지 않은 오류는 계속 실패한다. 최종 실행은 이러한 취소4건을 별도로 출력하며 통과했다. 문항/초안/확정 요청은 모두 가로챈 합성 자료로 실제 서버 쓰기는 없다.
- `node --check`·`--help` PASS, 외부 URL 입력은 종료1 거절. 제품/의존성 변경 없음으로 기존 프론트234개/백엔드378개·빌드는 재실행하지 않았다. 실제 Google·DB 영속·OS 클립보드·AI·채용 사이트 제출은 검증 범위 밖이며 F05 전체 완료가 아니다.
- 종료 시 프로젝트 컨테이너 중단·전용 Chrome/프로필 없음, 볼륨/worktree 보존. 로그 `.local/letter-workflow-browser-final.log`. 무료 Gemini 프로젝트 확인 대기/비활성 설정 유지, 실제 생성 호출 없음.

## 2026-12-28 지원 목록 브라우저 검증 완료 (F05 일부)

- 통합 브랜치 `test/application-list-browser-integration`, 검증 커밋 `93a6a5c` push 완료. 초안 PR https://github.com/dongjun1580/apply-track/pull/26 (base feature/gemini-reviewed-transmission). 다음 재개 시 이 브랜치와 최신 인수인계를 먼저 확인한다.

- 독립 worktree `H:/apply-track-list-browser`, 브랜치 `test/application-list-browser`에서 Cursor에 신규 검증 스크립트만 배정했다. 실행 메타데이터는 Grok 4.7 256K High. 통합 담당은 기존 목록 계약·실제 CSS 색·URL 필터·오류 문구를 대조한다. 제품 코드·API·DB 계약 변경은 계획하지 않는다.
- 한국 시각을 고정한 합성 자료로 오늘/임박/지난/상시/미확인 마감, 필터·페이지·주소 복원, 오류·재시도·잘못된 응답을 실제 Chrome에서 확인할 예정이다. 모든 API는 가로채고 실제 로그인·외부 API·업무 쓰기는 수행하지 않는다.
- `scripts/check-application-list-browser.mjs` 통합 후 Chrome20조건 PASS/FAIL0. 오늘 빨강/굵게·임박 주황, D-8·상시·미확인, 당일 지난 시각은 마감됨/빨강 아님·남은 시각은 한국 시각과 빨강, 상태·마감·정렬 쿼리, 페이지 조건 유지/필터 변경 시0페이지, 실제 새로고침 URL 복원, 빈 결과/401/503 재시도/잘못된 요약·페이지/잘못된 URL 차단/쓰기0건을 확인했다.
- 통합 검토에서 합성 페이지를 실제20개/총21개로 맞추고 상태·오늘 필터 자료를 일치시켰다. 초기 선택 이벤트 직후 React가 값을 복원해 검사 도구가 실패한 문제는 이벤트 전 옵션 검증과 최종 렌더링/요청 대기로 수정했다. 제품 오류로 기록하지 않는다. 모든 API 예외도 실패 집계한다.
- `node --check`·`--help` PASS, 외부 URL 입력은 종료1로 거절했다. 제품 코드 변경이 없어서 기존 프론트234개/백엔드378개·전체 빌드는 재실행하지 않았다. 실제 API 정렬·Google 로그인·Gemini·전체 지원 제출 흐름을 검증한 것은 아니다.
- 프론트 컨테이너 중단, 전용 Chrome/프로필 정리, 볼륨/worktree 보존. 실행 로그 `.local/application-list-browser-final.log`. 무료 프로젝트 확인은 계속 미완료이며 Gemini 활성 설정 변경/실제 생성 호출 없음.

## 2026-12-28 전송문 편집 보존 완료

- 별도 worktree `H:/apply-track-reviewed-ux`에서 Cursor 기본 모델의 실제 실행 메타데이터 `Grok 4.7 256K High`를 확인했다. 코드 리뷰와 두 프론트 파일 수정 초안을 회수하고 통합 담당이 검토했다. 개인 키트·비밀 설정은 전달하지 않았다.
- 같은 문서 추출 ID/버전/검토 revision·공고·문항에는 기존 편집문을 유지하는 seed key를 추가했다. 정책 재확인·확정 실패·목록 페이지 이동은 원문 재구성 사유에서 제외한다. 실제 원본 변경·명시적 재시도에는 새로 구성한다.
- 수정 전 브라우저 회귀에서 개인정보 검토 실패·정책 재확인·페이지 이동 3건 실패를 재현했다. 수정 후 전체64조건 PASS/FAIL0. 컨테이너 시작 대기 부족으로 발생한 탐색 실패는 제품 회귀 결과에서 구분했고 시작 후 재검증했다.
- 프론트 전체234개 PASS. 새 테스트의 ESLint 전역 선언 오류를 `globalThis.structuredClone`으로 고친 뒤 관련6개 재실행 PASS, lint/typecheck/build PASS. 테스트 실패/스킵0. 백엔드 코드는 변경하지 않아 기존378개를 재실행하지 않았다.
- 실행 종료: 프로젝트 컨테이너 중단, 테스트 전용 Chrome 종료. 볼륨과 분리 worktree 보존. main 병합·배포 없음. 로그는 `.local/reviewed-edit-{red,green,frontend,frontend-final}.log`에 보관했다.
- 실제 Gemini 생성은 호출하지 않았다. 무료 프로젝트 확인은 미완료이며 기존 비활성 설정을 유지한다.

- Updated (UTC): 2026-12-27T17:56:14Z
- Work item: F08
- Branch/worktree: feature/gemini-reviewed-transmission / H:/apply-track
- Draft PR: https://github.com/dongjun1580/apply-track/pull/25 (base feature/openai-letter-generation)

## Progress

API 단독 실행기 추가: scripts/check-gemini-api.py. 기본은 네트워크/쓰기 없는 preflight, 명시 --generate-once+운영자 무료확인/활성 설정이 있을 때만 합성1건. 고정 HTTPS/fixture, 리디렉션·재시도 없음, 배타적 시도기록·기존 결과 보호. Cursor 초안의 .env설정 해석/상태 오류를 검토·수정했고 중복읽기·불필요한 분기 정리/파일 전체쓰기/추가 파일 입력 거절을 보완했다.

사용자 승인대로 원본 보존/개인정보·기밀 제거/확인 후 무료 Gemini 전송 흐름을 구현했다. 검토문 편집·가림 제안·명시적 확인·변경 시 확인 초기화, V18 불변 작업 입력·정확 요청 지문·과거 조회·재요청, 검토문만 보내는 Gemini HTTP를 통합했다. 새 SDK/환경 없음. 기본 Gemini는 키/활성/무료 프로젝트 확인이 모두 필요하며 유료 OpenAI 자동 대체 없음.

## Validation

실행기 오프라인18개 실패/오류/스킵0 PASS. 임시.env/가짜 HTTP/동시 재요청/타임아웃/429/5xx/리디렉션/응답 상한/모델·문항·UTF16제한/비밀출력/파일보호 확인. 실제로는 기본 preflight만 실행해 keyConfiguredtrue/enabledfalse/freeProjectConfirmedfalse/readyfalse/generationRequestedfalse 확인. 실제 시도/결과 파일 생성 없음. 백엔드378개 회귀는 코드 무변경으로 재실행하지 않았다. 현재 실제 생성 호출은0회다.

2026-12-28 최종 전체: 백엔드378개 실패/오류/스킵0, test/bootJar 성공6분30초(test실재실행/bootJar UP-TO-DATE). .local/gemini-complete-regression.log/JUnit XML 합계 확인. 업무23테이블0행. 아래 이전 부분 검증보다 이 최종 전체 결과를 우선한다. API 합성 요청 JSON/schema/INCLUDED 제한/금지 메타데이터 부재 검사 완료. 실제 생성 없음.

프론트232개/lint/typecheck/build PASS(이후 안내 문구/저장 기록 표시 보완). Chrome 합성API61조건, HTTP78조건/readiness/health/홈HTML PASS. compileJava/compileTestJava PASS32초. 최초 백엔드 전체376개 중375PASS/미설정503 순서 오류1건 수정. 이후 관련60개 중59PASS/새 통합 테스트 JSON 조립 오류1건 수정 후 그1개 재실행 PASS/bootJar 성공1분37초. 최종 전체 회귀를 재실행한 결과가 아님. 자세한 범위는 docs/gemini-reviewed-transmission-validation.md. V17→V18 기존 모든 행 보존/필수·불변 전송문 probe PASS/ROLLBACK. 실제 V18 success·업무23테이블0행.

## Running commands / sessions

없음. 최종전체검증session10023 종료0, DB/프로젝트컨테이너중단. API단독 합성자료 병렬작성 Cursor 종료·검토통합 완료. 무료프로젝트답변전 Gemini활성·무료확인=false 유지. 실제 생성 요청 없음.

없음. backend/frontend/db 중단, 활성 프로젝트 컨테이너와 전용 Chrome/프로필 없음. 볼륨/worktree 보존. main 병합·배포 없음. 담당 Cursor 프로세스 없음.

## Next action / blockers

최신 명시 지시로 기존 제공 키 사용을 허용받았다. 숨김 입력으로 GetModel 인증 조회200/선택 모델 확인, 키 없음403/가짜 키400 비교 확인. 원문 없이 결과만 기록하고 ignored `.env`의 GEMINI_API_KEY에 저장했다. Gemini 활성/무료확인=false 유지. 생성 요청/개인 문서 전송 없음, 컨테이너 기동 없음. 키의 유효성과 무료 계정 여부는 별개라 Free/결제 미연결 여부를 사용자에게 질문했으며 응답 전 생성은 보류한다. API 단독 검증에는 Google 로그인 값이 필요 없다. 이전 미사용/미설정 문구보다 이 기록이 우선한다.

2026-12-28 후속: 실제 연결 설정을 점검했으나 Gemini 키/활성/무료확인 및 Google ID/시크릿 모두 로컬 파일·프로세스에 없다. 로컬 `.env`에 누락6항목만 추가해 입력 칸을 준비했다. 기존 비밀값 변경 없음, 새 비밀값/대화 노출 키 저장 없음, `.env` ignored 확인. 사용자가 재발급 Gemini 키·Google OAuth 값과 무료 프로젝트 확인을 로컬에 설정해야 다음 실제 호출이 가능하다. 기능 코드 변경/테스트 재실행/컨테이너 기동 없음.

새 Gemini 키는 로컬 비공개 환경에만 저장하고 무료 프로젝트/결제 미연결 여부를 계정에서 확인한다. 노출된 키는 사용/저장/전달하지 않았다. 실제 Google 로그인·새 키·Gemini 응답 품질·무료 계정 접근은 미검증이다. docs/gemini-live-verification.md의 합성1건 검증이 다음. 자동 익명화·Google 청구 상태 확인을 보장하지 않는다. 개인정보·민감·기밀은 사용자가 직접 제거/확인한다. 복잡한 문서 편집기·자동 제출·Gmail은 후속 범위다.
문항 OCR 입력칸 개선 시작. CLI 인자 전달 오류로 파일 기반 재시도. 검증 전.
Grok 초안 통합, 안내 축약 및 버튼 구분. 검증 중.
lint에서 누락 확인한 문항 수 표시 복구, 재검증.
fix/ocr-editor-integration 프론트 234개·lint·typecheck 통과. 브라우저·빌드 미실행.
문항 분리 시작. Cursor 파서/테스트, 통합 담당 화면·검증. 저장 전만 변경.
화면/초안 처리 연결. Cursor 지연으로 자체 파서 작성, 테스트 시작.
첫 검증 236 통과. Grok 파서·테스트 검토 통합 후 재검증.
최종 244개·lint·typecheck 통과, 준비 페이지 HTTP 200. 실계정 저장·브라우저 검증 미실행.
OCR 전체 추가 우회 수정 시작. dev 번들 반영 여부 확인 중.
OCR 공통 처리 연결, 프론트 재시작과 합성 화면 검증 전.
Grok 테스트로 한 줄 첫 문항 누락 발견·수정. Chrome 합성 신규 분리/중복 방지/기존 분리/쓰기 없음 통과. 전체 검사 중.
247개·lint·typecheck 통과. 3서비스 healthy. 실제 사용자 중복 삭제나 저장 없음.
문항 제한 분리 시작. Cursor 단위 테스트와 화면·추출 구현 병렬.
제한 추출·화면 통합. 브라우저 검증 전.
feat/prompt-limits Chrome 합성 제한 분리·375px·중복 방지 확인. 249개/lint/typecheck 통과. 실제 저장 없음.
문항 수정하기 및 저장 시 일괄 확인 시작. 브라우저 검증 스크립트 분리.
수정하기 UI 연결, 저장 시 확인 처리. 검증 전.
feat/question-edit 합성 Chrome 21개·249개/lint/typecheck 통과. 사용자 데이터 저장 없음.
답변 편집 개선 시작. Cursor 백엔드 확정 입력 계약, 통합 프론트·검증. reviewed만 유지.
Grok 수정 7개 파일 검토 통합. 서버 전체 테스트와 bootJar 시작.
프론트 249·lint·typecheck, 합성 Chrome 23개와 375px 캡처 확인. 서버 테스트 실행 중.
0446ea6 push. 백엔드 실행 중, 프론트 독립 production build 확인 후 dev 복원.
백엔드 전체 테스트·bootJar 성공, 프론트 build 성공. 백엔드 재시작.
브라우저 재실행 중 새로고침 이전 화면을 읽은 뒤 입력 실패. 초안 재조회 대기 조건 보완.
서버 378·bootJar 프론트 249·lint·typecheck·build 합성 Chrome 23개 최종 통과. 세 서비스 healthy.
Gemini 모의 생성·가져오기 검증 시작. 생성 off, 무료 조건 미확인. 실제 호출 없음.
기존 64조건, 단위 31 통과. 기존 handler 오류 집계 누락 보완, 합성 초안 편집·저장·복원 검증 중.
test/gemini-import Chrome 70 통과·실패 0, 생성 단위 31 통과. 실제 Gemini 요청 및 사용자 자료 전송 없음.
AI 확정·제출 연결 검증 시작. 합성 데이터만 사용.
공통 확정본과 검토·확정·재조회 테스트 초안. 생성 브라우저 실행 중.
생성·확정 72개, 기존 수동 제출 16개 통과. AI 제출 검증 준비.
AI 제출 및 기존 수동 제출 각 16조건 재실행 통과. 실제 DB·계정·외부 생성 없음.
면접 준비 요약과 자동 검증 묶음 시작. Cursor 제출 검사, 통합 화면·실행.
면접 준비·AGENTS 연속 진행·8개 자동 검사 통합. 실행 중.
첫 묶음 검사 공고/목록 취소 처리 및 제출일 표시 변경으로 4건 실패. 일치하는 Chrome 취소만 제외하고 날짜 조건 수정. 프론트 249개·lint·typecheck 통과.
두 번째 일괄 실행 8개 모두 성공, 193조건 통과. 프론트 249개·lint·typecheck 성공. 면접 준비 수동·AI 각각 18개.
시연 검증 갱신 시작. 합성 캡처 문항 저장 검사 추가, Cursor 문서 초안.
합성 문항 8조건 통과. 일괄 9개 시나리오 재검증 시작.
최종 9개 시나리오 201조건 통과. 시연 순서·실계정 검증 범위 기록. 실제 API·DB 쓰기 없음.
자동 진행 보완 시작. 서류 선택 브라우저 검사와 일괄 검증 통합.
Cursor Grok 서류 선택 모의 검사 통합. check-demo 실행 중.
check-demo 최종 통과. 249 단위·lint·typecheck·Chrome 211. 서류 선택 검사 별도 10 통과.
메일 문구 검토 시작. Cursor 합성 판별 규칙·테스트, 통합 화면·브라우저. Gmail 접근 없음.
화면 연결 및 판별 규칙 간소화, 긴 입력 차단. check-demo 검증 시작.
단위 254개, lint, typecheck 통과. Chrome 검증 진행 중.
check-demo 통과. Chrome 10개 묶음 215조건(전형 18), 단위 254, lint, typecheck. 실제 Gmail 접근 없음.
모의 메일 연결·동기화·감지 검토 시작. 서버, 화면, 통합 검증 분리.
서버·화면 통합, 프록시 검사 통과. 백엔드 HTTP 및 프론트 회귀 검증 시작.
Chrome 전형 22조건 통과. 연결 계정 자동 확인·시간 경계 검증 추가. Gradle 별도 컨테이너 내부 임시 복사로 검사.
Chrome 219조건, 단위 259, typecheck 통과. 테스트 전역 변수 lint 오류 수정 및 모의 상태 자동 갱신 추가 후 일괄 재검증.
동시 Gradle 실행 시 공유 캐시 잠금으로 추가 검사 차단. 선행 검사 종료 후 순차 재실행.
최종 프론트 단위 259, Chrome 219, lint·typecheck 통과. 별도 출력 디렉터리 빌드 시작.
프론트 운영 빌드, 최초 백엔드 HTTP 2건 및 bootJar 성공. 자동 확인 포함 추가 검사 진행.
자동 확인 포함 백엔드 3건과 bootJar 성공. 로컬 백엔드 재시작 및 경로 검사 시작.
로컬 3개 서비스 healthy, check-mail-demo-local 7건 통과. PR #45, 실제 Gmail 연결 없음.
Gmail 별도 동의 시작. 서버·화면·응답 검증 분리. 실제 권한 요청 없음.
Gmail 동의 화면과 서버 코드 통합. 응답 검사 및 합성 브라우저 검사 시작.
프론트 npm 준비 전 검사 시작으로 실패. 준비 후 재시도. 백엔드 Gmail 검사 시작.
Gmail 합성 Chrome 7개 및 프론트 단위 264, lint·typecheck 통과. 운영 빌드 시작.
백엔드 인증 5·Gmail 3, bootJar, 합성 Chrome 226 통과. 로컬 서버 반영 검사 시작.
PR #46. 운영 빌드 성공. 로컬 서버 재기동 후 Gmail 비로그인 7개·모의 메일 7개 통과. 외부 동의·조회 미실행.
Gmail 수집, 중복 방지 및 지원 연결 시작. 실계정 접근 없음.
응답 검사 6건 통과, Gmail API 및 화면 통합 후 Chrome 검사.
Gmail 어댑터·서비스 합성 검사와 인증·모의 메일 회귀 시작.
Gradle test 및 bootJar 성공. 결과 집계용 grep 오류. 브라우저 progress mock requestId 순서 수정. 로컬 반영 시작.
수정 후 전형 24건 성공. 보관 범위 표시 후 프론트 재검사 및 빌드.
프론트 단위 269·Chrome 233·lint·typecheck·운영 빌드 성공. 로컬 서버 반영, 비로그인 14+7조건 통과. 실제 Google 접근 없음.
사용자 화면에서 실제 Gmail 연결·조회 성공(0건) 확인. 자동 확인과 합성 판별 검증 시작. 추가 실메일 조회 없음.
자동 확인 화면 및 스케줄 통합. 프록시 단위 검사 통과, 프론트 일괄 검증 시작.
자동 확인·한국어 결과 판별 합성 테스트 및 로그인·메일 회귀 검사 시작.
백엔드 28·bootJar 통과. 전환 중 읽기 취소 확인 후 Gmail 16 통과. 연결 만료 검증 포함 재실행.
2026-12-31 재개. 만료 표시 검사 실패 및 Docker 중단 확인. 컨테이너 복구 후 검사.
복구 후 만료 검사 포함 19건 통과. 전체 검증과 운영 빌드 진행.
재개 후 프론트 단위 269, Chrome 240, lint·typecheck·운영 빌드, 로컬 비로그인 19+7 통과. 백엔드 28 및 bootJar 기존 성공 기록 확인. 실제 Gmail 자동 조회 미실행.
Gmail 만료·재연결과 401 처리 시작. 자동 갱신 권한 추가 없음.
Gmail 상태 응답 5건 통과. 만료·재연결 및 거절 경로 통합 검증 시작.
인증·일시 오류·권한 교체 합성 검사 시작.
프론트 단위 269개·lint·typecheck·Chrome 248조건 통과. 운영 빌드 시작.
백엔드 32건 및 bootJar 통과. 로컬 재시작 후 비로그인 검사 시작.
운영 빌드 성공. 백엔드 재시작 후 Gmail 19·모의 7 비로그인 검사 통과. 실제 Google 호출 없이 검증 완료. 장기 연결 보관 검토 기록.
Gmail 검색 범위 안내와 빈 목록 구분 시작. 기존 서버 검색 조건 유지.
상태별 빈 목록 및 검색 범위 구현. 375px와 다른 지원 연결 상태 포함 회귀 검사 시작.
Gmail 단독 Chrome 34건 및 단위·lint·typecheck 통과. 별도 출력 디렉터리 빌드 시작.
프론트 단위 278·Chrome 256·lint·typecheck·운영 빌드 성공. 추가 Gmail 호출 없음.
회사명으로 누락 메일 직접 검색 시작. 지원 완료의 회사명만 사용, 실제 계정 접근 없음.
회사명 검색 서비스·화면·Google 어댑터 통합. 컨테이너 테스트 시작, 결과 미확인.
Gmail·auth·maildemo 테스트와 bootJar 성공. 프론트 검사 및 서버 재시작 후 비로그인 검증 진행.
64af7f4 push. Gmail 비로그인 22·모의 메일 7·프론트 단위 278·lint·typecheck 통과. 합성 Chrome 및 운영 빌드 진행 중.
Chrome 11묶음 257조건 및 운영 빌드 성공. 실제 Gmail 요청 없음.
Gmail 검색→전형 저장→재조회 통합 테스트 작성. Cursor 화면 검사 분리. PostgreSQL 합성 테스트 시작, 미검증.
47개 중 1건 동일 요청 재전송 기대값 오류. 동일 요청은 기존 번호 유지, 변경 요청은 409로 구분해 재검증.
전형 Chrome 28조건 통과. 저장 요청 이력을 모두 보존하도록 Cursor 초안 수정. 전체 합성 검사 시작.
Gmail·progress 47개 재검증 통과. Spring Security + MockMvc + PostgreSQL, 외부 연결은 대체. 브라우저 전체 진행 중.
Chrome 전체 11묶음 259조건 통과. 서버와 브라우저 분리 검증 범위 기록.
동일 회사 2개 공고의 합성 메일 연결·전형 분리 검증 시작. 서버 테스트와 Cursor 화면 검사 병렬 진행.
서버 48개 중 단일 후보 배열 비교 1건 실패. 배열 전용 matcher로 재검증. 브라우저 전체 실행 중.
Cursor 브라우저 초안 검토 후 연결 전후 숨김 검사 보강. 합성 Chrome 11묶음 260조건 성공.
Gmail·progress 서버 48개 재실행 성공. 미연결 후보 공유와 연결 후 분리 범위 문서화.
메일 연결 해제와 재연결 서버 구현. 기존 전형 유지·오래된 요청 충돌·CSRF 테스트 시작. Cursor 화면과 브라우저 검증 병렬.
서버 48개 및 bootJar 통과. 로컬 서버 재시작과 화면 검증 진행.
프론트 단위 278·lint·타입 검사와 비로그인 Gmail 24·모의 메일 7 통과. 브라우저·운영 빌드 진행 중.
Chrome 11묶음 262조건과 운영 빌드 성공. 로컬 반영 완료. 실제 Gmail 호출 없음.
지원별 회사명·공고 제목 응답과 연결 대상 화면, 긴 제목의 375px 검사 병렬 개발. 미검증.
메일 검색 회사명과 표시값을 제출 당시 정보로 통일. 서버 회귀 테스트 시작.
서버 48개 및 bootJar, 프론트 단위 279 통과. 브라우저·운영 빌드 및 로컬 재시작 진행.
프론트 lint·typecheck·Chrome 263조건·운영 빌드 및 로컬 비로그인 24+7 통과. 세 컨테이너 정상.
회사명·공고 제목 부분 검색 시작. q 인코딩, 필터·페이지 및 길이 검증 작성. 서버/화면/Chrome 병렬 진행 중.
검색 쿼리 단위 9개 통과. applications 서버 테스트 및 빌드 시작.
applications 77개와 bootJar 통과. 로컬 반영 시작.
목록 Chrome 26조건, 프론트 단위 281개, lint·typecheck 및 비로그인 검색 API 5건 통과. 전체 합성 브라우저와 운영 빌드 진행.
전체 합성 Chrome 269조건 및 운영 빌드 통과. 검색 계약과 인수인계 갱신.
상세 복귀 조건 보존 및 마지막 페이지 소멸 시 보정 구현. Cursor Chrome 시나리오 병렬 진행.
목록 쿼리 단위 11개 통과. 프론트 재시작 및 전체 단위·lint·타입·빌드 시작.
npm test 스크립트 없음. 프로젝트 표준 node --test 명령으로 재실행. 전체 단위 통과, lint·타입·빌드 진행.
상세 복귀 Chrome 33조건 및 프론트 단위 283·lint·타입 검사·운영 빌드 성공. 전체 Chrome 검사 시작.
전체 Chrome 276조건과 별도 휴지통 이동 합성 검사 통과. 실제 데이터 변경 없음.
공고 수정·준비·전형·일정 이동 시 목록 조건 전달 구현. 자기소개서와 브라우저 2종 병렬 진행.
목록 단위 13개 성공. 수정·자기소개서 통합 후 프론트 검사 시작.
프론트 단위 285·lint·타입 검사, 공고 수정 및 준비 Chrome 검사와 하위 10경로 HTML 복귀 링크 확인 통과. 전체 브라우저·빌드 진행.
통합 검증 완료. Chrome 281조건·단위 285·lint·타입 검사·운영 빌드 성공.
기본 서류 등록·판독 후 지원 복귀 구현. 서류 선택 자동 변경 없음. 통합 검사 시작.
합성 PDF 등록→이력→복귀→선택·저장 19조건 통과. 미저장 경고와 취소 검증 추가 후 전체 재실행.
통합 검증 완료. 단위 287·Chrome 291조건·lint·타입·운영 빌드 성공. 등록 및 판독 3경로 확인.
수정안 생성 및 자기소개서 작성 중 읽기 화면 새 탭으로 분리. 프론트 단위·타입·lint·빌드 재검증 시작.
판독 새 탭 대상 검증 포함 Chrome 292조건·단위 287·lint·타입·운영 빌드 성공.
