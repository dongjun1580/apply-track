# 프로젝트 기준과 인수인계

최종 갱신: 2026-12-31. 다음 대화에서는 루트 `AGENTS.md`와 이 문서를 먼저 읽는다. 작업 후 실제 결정·구현·검증 결과와 다음 작업을 갱신한다.

## 2026-12-31 최신 상태 — 여기서 재개

- 진행 방식 재확인. 사용자는 PR 생성 여부와 관계없이 연결된 구현·검증·수정을 연속 진행하도록 요청했다. PR은 중간 저장과 검토에 사용한다.
- feat/generation-reading (#59 후속). 자기소개서 초안과 수정안 생성 화면에서 판독 기록·결과를 새 탭으로 열어 원래 탭에서 작업을 이어 간다. 생성 화면의 링크 4개 주소와 새 탭 설정을 검사했다. 새 탭을 직접 열거나 실제 AI에 전송하지 않았다. 단위 287·합성 Chrome 292조건·lint·타입·운영 빌드 통과.
- 다음 검토 후보는 실제 시연 준비를 위해 지원 등록부터 제출본 확인까지 남은 검증 범위를 정리하는 일이다.

### 앞서 완료한 서류 등록 작업

- feat/document-return (#58 후속). 지원별 기본 문서 선택에서 부족한 종류로 등록 화면을 열고, 버전 읽기 이력·결과에서도 원래 지원과 목록 조건으로 복귀한다. 파일 등록만으로 선택을 바꾸지 않는다. 미저장 선택이 있을 때 등록·읽기로 이동하면 확인한다.
- Cursor Grok의 브라우저 초안과 등록·판독 병렬 작업 통합. 합성 PDF 등록→이력→복귀→명시적 선택 저장→새로고침 시 이전 이력서 유지 확인. 단위 287·lint·타입·운영 빌드·Chrome 11묶음 291조건, 별도 로컬 3경로 링크 확인 통과. 실제 파일·계정 변경 없음.

### 이전 작업 기록

- feat/workflow-return (#57 후속). 수정 저장·취소, 지원 준비, 문서 선택, 캡처 이력, 자기소개서 초안·수정안 생성, 전형·일정에서 목록 복귀 조건을 보존한다. 하위 화면의 list에는 정규화한 조건만 담고 자체 페이지 및 API와 분리한다.
- Cursor Grok의 준비 화면 검사와 수정·자기소개서 병렬 작업을 통합했다. 단위 285·lint·타입·운영 빌드, 합성 Chrome 11묶음 281조건, 별도 로컬 10경로 HTML 링크 확인 통과. 실제 계정 변경 없음. 다음 검토 후보는 지원별 화면을 벗어나는 기본 서류 등록 후 원래 지원으로 돌아오는 동선이다.

### 이전 진행 기록

- feat/list-return (#56 후속). 목록에서 연 상세의 지원 목록 링크와 휴지통 이동 완료 시 적용된 검색어·필터·정렬·페이지·크기를 복원한다. 사라진 페이지는 마지막 유효 페이지로 보정한다. 상세 API에는 목록 조건을 보내지 않는다.
- Cursor Grok 브라우저 초안을 간소화해 통합했다. 프론트 단위 283·lint·타입 검사·운영 빌드·합성 Chrome 11묶음 276조건 통과. 별도 일회성 합성 검사로 휴지통 이동 직후 페이지 보정과 정렬 유지도 확인했다. 실제 계정 변경 없음. 다음 후보는 공고 수정 후 상세로 복귀하는 경로에서도 목록 조건을 유지하는 개선이다.

### 이전 작업 기록

- feat/application-search (#55 후속). 지원 목록에서 회사명·공고 제목을 부분 검색한다. 입력 후 Enter 또는 검색 버튼으로 적용하고 검색 지우기는 기존 필터와 정렬을 유지한다. 검색어 q는 URL에 남는다. 첫 화면은 준비 중만 보이므로 지원 완료 건은 상태를 바꿔 검색한다. DB 변경 없음.
- Cursor Grok 화면 초안과 서버·브라우저 작업을 병렬 통합했다. 지원 관리 서버 77개와 bootJar, 프론트 단위 281개·lint·타입 검사·Chrome 11묶음 269조건·운영 빌드 및 비로그인 검색 API 5건 통과. 로컬 재시작 완료. 실제 계정 검색은 미실행. 다음 후보는 상세에서 목록으로 돌아갈 때 검색어와 페이지 유지 여부 점검이다.

### 이전 작업 기록

- feat/gmail-target (#54 후속). 전형 조회와 저장 응답에 회사명·공고 제목을 포함한다. 제출 기록이 있으면 제출 당시 값을 표시하고 동일 회사명으로 Gmail 검색한다. 현재 지원의 연결 대상은 검색 위와 메일별 연결 버튼 옆, 해제 확인에 표시한다. DB 변경 없음.
- Cursor Grok 화면 초안과 서버 병렬 작업을 통합했다. Gmail·progress 48개 및 bootJar, 프론트 단위 279·lint·typecheck·Chrome 11묶음 263조건(375px 포함)·운영 빌드, 비로그인 24+7 통과. 세 컨테이너 정상. 실제 Gmail 요청 없음. 다음 후보는 지원 목록에서 회사명과 공고 제목으로 지원 건을 빠르게 찾는 검색 기능의 필요성 검토다.

### 이전 반영 기록

- feat/gmail-unlink (#53 후속). 전형·결과 관리에서 현재 지원에 연결한 메일만 해제 확인 후 미연결로 되돌린다. 다른 지원에서 수동 재연결 가능. 저장 결과·초안·Gmail 원본은 유지한다. 같은 해제 재시도는 허용하고 다른 지원으로 옮긴 뒤 이전 요청은 409로 차단한다.
- Cursor Grok 화면 초안과 병렬 브라우저 검사를 통합했다. Gmail·progress 48개와 bootJar, 프론트 단위 278·lint·typecheck·Chrome 262조건·운영 빌드, 비로그인 24+7 통과. 로컬 재시작 완료. 실제 Gmail 호출 없음. 다음 후보는 같은 회사의 공고를 구분하기 쉽도록 연결 직전에 공고 제목을 표시하는 개선이다.

### 이전 진행 기록

- test/gmail-isolation (#52 후속). 같은 회사의 두 공고에서 메일 중복 연결 차단과 개별 전형 결과 분리를 확인했다. 미연결 메일은 두 공고에 모두 표시될 수 있어 첫 연결은 사용자가 판단한다. Cursor Grok 화면 초안에 연결 후 검사까지 추가했다. 서버 Gmail·progress 48개 및 합성 Chrome 11묶음 260조건 통과. 실제 Gmail 호출이나 제품 변경은 없다.

- test/gmail-progress (#51 후속). Gmail 회사명 검색 → 연결 → 직접 저장 → 권한 만료 후 재조회 검증 완료. Gmail·progress 서버 47개 및 합성 Chrome 11묶음 259조건 통과. 서버는 MockMvc·PostgreSQL, 화면은 합성 API로 분리했다. Cursor Grok의 브라우저 초안을 통합하면서 저장 이력을 모두 검사하도록 보완했다. 제품 코드 변경과 실제 Google 호출은 없다.

### 이전 검증 기록

- feat/gmail-company (#50 후속). 지원 완료 → 전형·결과 관리 → Gmail에서 확인한 메일 연결 → 회사명으로 추가 검색. 클릭 시 저장된 회사명으로 최근 30일 첫 5건을 임시 목록에 합친다. 자동 연결·전형 저장 없음. 일반 확인의 성공 시각·페이지 유지. Cursor가 Google 어댑터와 테스트를 작성하고 서비스와 화면을 병렬 통합했다.
- Gmail·auth·maildemo 테스트 및 bootJar, 프론트 단위 278·lint·typecheck·Chrome 257·운영 빌드, 비로그인 22+7 통과. 로컬 재시작 완료. 실제 Gmail 회사명 검색은 미실행. 다음 검증 후보는 합성 계정으로 메일 검색부터 전형 저장·재조회까지 서버 통합 검증이다.

### 이전 진행 기록

- feat/gmail-empty (#49 후속). Gmail 검토 목록이 비었을 때 첫 조회 전·진행 중·실패·다음 페이지·무시·다른 지원 연결·검색 결과 없음으로 구분한다. 검색 범위와 보관 기준을 펼쳐 볼 수 있고, 새로고침은 서버의 목록만 다시 읽는다. 서버 검색어와 권한 변경 없음. 프론트 단위 278개, Chrome 256조건(375px 및 다른 지원 제목 숨김 포함), lint·typecheck·운영 빌드 통과. 실제 메일 조회 없음. 다음 개선 후보는 검색 누락 시 사용자가 선택한 회사명으로 추가 검색하는 기능이며 검색 범위·보관 방식 검토가 필요하다.

## 이전 작업 (만료 처리)

- feat/gmail-reconnect (#48 후속). Gmail 연결 응답에 expiresAt 추가. 한국 시간 만료 예정 시각·남은 시간과 10분 전 경고, 사용 중 연결 종료 시 재연결 버튼 제공. 직접 해제와 만료를 구분한다. Google 401은 요청 당시의 권한만 폐기하고 자동 확인을 멈춘다. 403·429·5xx는 기존 재시도 정책을 유지한다. 재연결 후 자동 확인은 기본 꺼짐이다.
- 합성 백엔드 인증·메일 32개, 프론트 단위 269개, lint·typecheck, Chrome 11묶음 248조건, 양쪽 빌드 통과. 실계정 메일·갱신 토큰 접근 없음. 장기 연결 검토는 docs/authentication.md에 기록했다. 현재 임시 권한을 유지하며 다음 검토 대상은 실제 채용 메일이 없을 때 검색 범위와 누락 가능성을 설명하는 화면이다.

## 이전 작업

- feat/gmail-auto (#47 후속). 사용자가 실계정 Gmail 연결과 수동 확인 성공(0건)을 화면으로 확인했다. 서버 재시작 후 재연결이 필요하다. Gmail 연결 → 자동 확인 켜기에서 사용자가 직접 켜야 한다. 첫 수집 이후 10분 간격, 실패 시 1·2·4·8·10분 재시도. 끄기와 권한 만료 시 중단하며 서버 재시작 후 기본 꺼짐이다. 한국어 명시적 결과 판별과 모호한 문구 보류를 보완했다.
- 중단 후 Docker를 복구하고 만료 화면 단독 검사 19개 및 전체 Chrome 11묶음 240조건, 단위 269개, lint·typecheck, 프론트 빌드, 로컬 비로그인 19+7조건 통과. 중단 전 백엔드 집중 검사 28개와 bootJar 통과. 추가 실메일 접근 없음. 자동 확인은 합성 응답으로 검증했다. 다음 과제는 임시 연결 만료 뒤 재연결 안내와 장기 갱신 권한·보관 정책 검토다.

- feat/gmail-inbox (#46 후속). Gmail 연결 → 채용 메일 검토 → 채용 메일 확인. 최근 30일 키워드 조회, 5건씩 페이지 처리·재시도, 중복 제거, 제목과 미리보기를 이용한 결과 추정, 무시와 본인 지원 완료 건 연결, 전형 입력 후 별도 저장 구현. 세션과 별개로 임시 권한의 유효기간 동안만 접근 가능하며 결과는 최대 100건 메모리 보관한다. docs/api-contract.md 참고.
- 프론트 단위 269개·lint·typecheck, 합성 Chrome 11묶음 233조건, Gradle Gmail·auth·maildemo 테스트와 bootJar, 로컬 비로그인 14+7조건 통과. GMAIL_CONSENT_ENABLED 기본 false 유지. 실제 동의나 개인 메일 조회 없음. 다음은 실계정 접근 없이 자동 확인을 위한 사용자 설정·중단·재시도, 임시 연결 만료 처리를 검증한다. 현재는 직접 조회만 가능하다.

- feat/gmail-consent (#46, 기반 #45). 지원 목록 → Gmail 연결(/gmail). Google 로그인과 분리한 읽기 전용 임시 동의, 사용자·세션·5분 state 및 PKCE, 실패·취소·재시도·해제, 만료 정리 구현. GMAIL_CONSENT_ENABLED 기본 false, 별도 콜백 설정은 docs/authentication.md 참고. 서버 재시작 시 초기화. 모의 메일함과 독립적이다.
- 인증 5개와 Gmail 3개, 프론트 단위 264개·lint·typecheck, 합성 Chrome 11묶음 226조건, 양쪽 빌드 통과. 로컬 백엔드 적용 후 Gmail·모의 메일 비로그인 검사 각 7개 통과. Google 실제 권한 요청·메일 조회 없음. 다음은 메일 조회용 출력 포트와 합성 응답 기반 페이지 처리·중복 방지·오류 복구를 연결한다. 실메일 조회 및 장기 갱신 토큰 저장은 아직 미구현이다.

- feat/mail-simulation (#45, 기반 #44). 지원 완료 → 전형·결과 관리 → 채용 메일함 체험. 로그인 계정별 모의 연결·해제, 약 1분 자동 확인, 실패·복구, 중복 방지, 검토 완료·무시, 전형 입력 후 직접 저장까지 연결했다. 고정 예시 4개만 처리하고 서버 재시작 또는 해제 시 초기화한다. 실제 Gmail 권한·메일 수집·실메일 자동 판별은 미구현이다.
- 백엔드 메일 HTTP 2개와 자동 확인 1개, 프론트 단위 259개, lint·typecheck, Chrome 합성 219조건, 양쪽 빌드, 로컬 비로그인 7조건 통과. 백엔드 재시작 후 3개 서비스 정상. Gradle 공유 캐시를 사용하는 실행은 순차 처리한다. 다음은 실제 Gmail 연결 동의를 서비스 로그인과 분리하고 메일 접근 없이 인증 오류·취소 경로부터 검증한다. 구현·검증·중간 저장 사이에 사용자 진행 요청을 기다리지 않는다.

- feat/mail-preview (#43 후속). 지원 완료 → 전형·결과 관리에서 메일 문구를 로컬 판별하고 사용자가 고른 전형에 결과를 입력한다. 저장 전 서버 변경 없음. 조회 안내는 일정·할 일로 연결한다. Cursor Grok 판별 초안을 검토·간소화했다. check-demo 단위 254개, lint, typecheck, 합성 Chrome 215조건 통과. Gmail 실계정 접근 없음. 다음은 F03 Gmail 연결·해제 및 동기화 상태를 모의 어댑터로 검증하고 F04 감지 검토로 연결한다.

- test/auto-demo (#42 후속). 단계별 진행 요청 없이 합의된 목표까지 연속 수행. node scripts/check-demo.mjs로 프론트 단위 249개, lint, typecheck, 합성 Chrome 10개 시나리오 211조건 통과. 서류 선택과 버전 보존 자동 검사 편입 완료. 백그라운드 개발 예약은 설정하지 않았다. 실제 계정과 외부 연동 검증 범위는 docs/demo-validation.md 참고.

- test/demo-preparation (#41 후속). 시연 문서와 일괄 검사 갱신. 합성 캡처 판독 결과 분리·제한 수정·저장 실패 보존·재시도·복원 8개 추가, Chrome 9개 시나리오 201조건 통과. 실제 이미지 판독 및 실계정 DB 연결은 별도. 다음 자동 검증 후보는 지원별 이력서·자기소개서 선택과 이전 파일 유지 검사를 일괄 실행에 편입하는 작업이다.

- feat/interview-review (#40 후속). 합의 범위 연속 진행 지침과 node scripts/check-browser-suite.mjs 추가. 지원 완료 상세의 면접 준비에 제출본·당시 공고·일정/전형 링크 통합. 브라우저 8개 묶음 193조건, 프론트 249개·lint·typecheck 통과. 실제 외부 호출 없음. 다음은 시연 전 전체 흐름의 미검증 항목 정리와 합성 시연 점검. 자동 실행은 세션 내 작업과 명령 기반이며 정기 예약 없음.

- test/ai-submission (#39 후속). 합성 AI 답변 수정·확정·준비 중 유지 72조건, 제출 기록·제출본 연결·읽기 전용 재조회 AI/수동 각각 16조건 통과. 공유 합성 확정본을 쓰는 별도 Chrome 검사이며 실제 생성·DB·지원 없음. 다음은 면접 준비 시 지원 상세에서 보관한 이력서와 자기소개서 재확인 동선 점검.

- test/gemini-import (#38 후속). Gemini 모의 응답의 명시적 초안 가져오기·실시간 글자 수·편집 저장·재조회 검증 추가. Chrome 70개와 생성 단위 31개 통과. 키 설정 여부만 확인, 생성 및 무료 확인 플래그 모두 false. 실제 전송 없음. 다음은 합성 AI 초안 확정·제출본 연결 검증.

- feat/letter-editor (#37 후속, 0446ea6). 답변별 카드와 실시간 사용량/남은 분량, 공고·서류 접기. 사이트 확인 체크와 요청 필드 제거, 답변 검토만 유지. 백엔드 378·bootJar, 프론트 249·lint·typecheck·build, 합성 Chrome 23개(375px 포함) 통과. 재조회 대기 보완. 세 서비스 healthy, 재로그인 필요할 수 있음. 다음은 실제 계정 선택 검증 또는 무료 조건 확인 전 Gemini 모의 검증. 실제 문서 외부 전송 없음.

- feat/question-edit (#36 후속). 문항 요약과 수정하기, 개별 확인 체크 제거. 문항 저장 시 전체 확인 처리. 합성 Chrome 21개, 249개/lint/typecheck 통과. 다음 실제 저장·초안 확인.

- feat/prompt-limits (#35 후속). 캡처·분리 시 끝 괄호의 글자/바이트 제한 추출, 문항 옆에 배치. 기존 단일 문항은 분리 버튼, 다른 수동 제한 유지. Chrome 합성 500/700/500·기존 단일·중복·375px 통과, 249개/lint/typecheck 통과. 다음 실제 문항 저장 재조회.

- fix/ocr-auto-split (#34 후속). OCR 다문항 전체·선택 추가 공통 분리, 안내문 제외 표시, 동일 묶음 재추가 차단. 프론트 재시작 후 Chrome 합성 3문항 추가·중복 차단·기존 분리·쓰기 없음, 247개/lint/typecheck 통과. 기존 사용자 중복은 삭제하지 않음. 다음 실제 분리 저장 확인.

- feat/split-questions-integration (#33 후속). 캡처 및 합쳐진 기존 문항에 분리 미리보기와 명시적 적용 추가. 첫 ID·제한 유지, 확인 초기화, 별도 저장. 244개/lint/typecheck 및 준비 페이지 HTTP 200. 다음은 실제 문항 분리·저장 재조회, 직접 작성 초안 확인.

- fix/ocr-editor-integration (#32 후속). 사용자 문항 저장 확인. 캡처 읽기 편집칸 10줄, 원문 접기, 선택/전체 추가 버튼 구분. 저장 동작 동일. 프론트 234개·lint·typecheck 통과, 실제 화면 재확인과 직접 작성 초안 중간 저장이 다음 단계.

- 현재 브랜치 `feat/source-picker-ux-integration`, [초안 PR #32](https://github.com/dongjun1580/apply-track/pull/32), base=`fix/extraction-readability-integration` (#31). UI/검증 커밋 `3a2bc2d` push 완료. 아래 #31 현재 브랜치 설명은 이전 상태다.

- 지원 서류 선택 UX 개선: 사용자가 반복되는 버전 설명/넓은 간격을 불편하다고 보고해 파일명 중심 요약·저장 전/저장됨, 최신 파일 '이 파일 선택' 원클릭·이전 파일 보조 메뉴, 없는 분류 등록 링크, 좁은 화면 줄바꿈을 적용했다. 등록본 번호는 보조로 남기고 기존 exact-version 선택/저장/hidden/read-only 계약을 유지한다. 자동 최신 선택/자동 저장/API·DB 변경 없음. Cursor Grok 4.7 분리 worktree 초안을 검토·보완했다.
- 전체 프론트234개/lint/typecheck/build PASS. 임시 합성 Chrome에서 최신/이전 선택·400 뒤 유지/정확 재시도·새로고침·숨김/읽기 전용·375px 넘침 없음·예상 밖 API0 확인 PASS. 사용자 파일/원문/실제 선택을 외부에 보내거나 바꾸지 않았다. 최종3서비스healthy로 UI 확인용 유지, 테스트 Chrome/프로필 정리. 다음은 사용자 새로고침 후 파일 중심 선택 화면 확인과 기본 자기소개서 분류 등록/지원 준비 문항 연결이다.

- 가독성 수정 사용자 확인: 새로고침 후 '제대로 보여'라고 응답해 실제 문서 화면의 표시 개선을 사용자에게 확인받았다. 다음 실제 계정 검증은 테스트 공고의 기본 문서 선택 저장/재조회이며 파일 등록·추출 표시와 구분해 진행한다. 사용자 문서 원문을 외부로 보내지 않는다.

- 현재 브랜치 `fix/extraction-readability-integration`, [초안 PR #31](https://github.com/dongjun1580/apply-track/pull/31), base=`feature/paste-first-posting-integration` (#30). 가독성 변경/검증 커밋 `66763f8` push 완료. 아래 #30 현재 브랜치 설명은 이전 상태다.

- 실제 기본 서류 등록/추출 화면을 사용자 첨부로 확인했다. PDF 버전1 메타데이터와 추출 본문 표시까지 확인했으며 원본 대비 추출 완전성/정확성을 검증한 것은 아니다. 문서명/본문은 기록이나 외부 도구에 복사하지 않았다. 사용자 피드백인 불규칙 간격을 표시 개선으로 처리했다.
- 추출 상세 기본 '읽기 편하게'는 CSS pre-line/lineHeight1.65로 연속 공백을 접고 줄바꿈을 유지하며, '추출 원문'은 기존 pre-wrap으로 돌아간다. 모드 전환은 같은 item.text를 표시하고 원문/검토/AI 입력/DB를 바꾸지 않는다. Cursor Grok 4.7 화면1파일 초안을 검토했고 글꼴 상속을 보완했다. 프론트234개 통과, 최종 lint/typecheck/build PASS, 합성 브라우저에서 원문 textContent 보존/스타일·전환·쓰기0건 PASS. 개인 파일을 외부에 보내지 않았다.
- 최종 backend/frontend/db healthy, 사용자 확인을 위해 켜 둔다. 테스트 브라우저/프로필 정리, 볼륨/worktree 보존. 다음은 사용자 화면 새로고침 후 가독성 확인과 기본 자기소개서 분류/지원 문서 선택 연결이다. 실제 PDF의 누락된 띄어쓰기·읽기 순서는 원본 대조가 필요하며 표시 변경이 교정 완료를 뜻하지 않는다.

- 실제 계정 첫 저장 흐름 사용자 확인 완료: Google 로그인 후 개인정보 없는 테스트 공고를 준비 중으로 저장했고 첨부 상세 화면에서 회사·제목·마감·본문·자격 요건을 확인했다. 이어 사용자가 로그아웃 후 같은 계정으로 재로그인해 목록에 같은 테스트 공고가 정상 표시됨을 알렸고 목록 화면으로 확인했다. 실제 로그인→공고 저장→목록 재조회→로그아웃/재로그인 후 보존을 사용자 조작/화면 증거로 검증했다. 별도 새로고침 여부·로그아웃 상태의 접근 차단·다른 계정 격리는 이 보고만으로 추가 확정하지 않는다. 실제 파일/문항/자기소개서·제출본 전체 시연은 아직 남아 있다. 테스트 공고는 사용자 데이터이므로 삭제하지 않고 유지한다.

- Google 실제 로그인 사용자 확인: 사용자가 로그인 성공을 알렸고 첨부 화면에서 서비스로 복귀한 뒤 로그인 표시 이름/로그아웃 버튼이 보임을 확인했다. 본인 브라우저 Google 로그인·callback 후 세션 표시까지 사용자 보고/화면으로 검증했다. 실제 합성 지원 저장/새로고침·목록 재조회/로그아웃·재로그인 후 보존은 아직 미검증이다. 사용자 브라우저 세션을 가져오거나 비밀값을 읽지 않았다. 해당 저장 검증을 위해 기존 서비스를 계속 켜 둔다.

- 최신 Google 연결 상태: 사용자가 `.env` 저장을 알렸고 ID/Secret 설정true·ID 접미사 형식/로컬 redirect 일치true를 값 없이 확인했다. Compose up --wait 종료0/3서비스healthy, `scripts/check-google-login.ps1` 종료0 PASS(인증 이동·redirect/code·로그인3권한·필수 파라미터 존재). 실제 계정 로그인/동의/callback·지원 저장은 미검증이며 사용자 본인 브라우저 확인을 기다린다. 아래 미설정 기록보다 이 상태가 우선한다. 사용자 로그인에 필요해 localhost3000/8080 서비스를 의도적으로 켜 두었다. 실제 로그인 완료 후 합성 지원 저장/재조회/로그아웃을 확인하고 종료 시 중단한다. 코드·비밀값·Gemini 플래그 변경/추가 전체 테스트는 없다.

- 실제 Google 로그인 검증 준비 점검: 로컬 `.env`·프로세스의 GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET가 모두 비어 있다(설정 여부만 출력). 값 변경 없음, `.env` Git 제외·프로젝트 컨테이너 미실행 확인. 기존 [Google 연결 가이드](google-login-local.md)와 검사 스크립트가 준비돼 있으나 두 값이 없어 실제 로그인/저장 검증은 진행하지 않았다. 사용자에게 발급·설정 안내 또는 설정 완료 여부 질문을 보냈다. Gemini 키와 별개이며 사람인 승인 없이 진행 가능하다. 코드/새 도구/추가 검사 래퍼를 만들지 않았다.

- 현재 브랜치 `feature/paste-first-posting-integration`, [초안 PR #30](https://github.com/dongjun1580/apply-track/pull/30), base=`test/progress-planning-browser-integration` (#29). 구현/검증 커밋 `9ef7b88` push 완료. 아래12월28일 브랜치 설명은 이전 상태다.

- 사용자는 사람인 공고 API 사용이 어려울 가능성을 확인했고 API 없이 진행할 흐름을 요청했다. 등록 기본 경로를 본문 붙여넣기→후보 확인/직접 보완→로그인 후 준비 중 저장으로 바꿨다. 주소는 참고용 선택 입력, 자동 가져오기는 기본으로 접힌 선택 기능이다. 주소만으로 항상 등록 정보가 채워짐을 완료 조건으로 두지 않는다. 기존 조회를 제거하거나 크롤링으로 우회하지 않는다.
- Cursor Grok 4.7 256K High의 분리 worktree 초안을 통합 검토했다. 화면2파일 변경, 기존 API/DB/파서/저장 인증·요청 키 계약 유지. 전체 프론트234개/lint/typecheck/build PASS, 붙여넣기 Chrome14조건 PASS/FAIL0. 합성 인증/조회503 응답으로 자동 조회 실패 뒤 본문/편집 필드/참고 주소 보존과 복귀를 확인했다. 실제 Google/사람인/Gemini·지원 저장은 검증하지 않았다. 백엔드 변경이 없어 기존378개는 재실행하지 않았다.
- Docker 엔진을 기존 Desktop으로 시작해 검증했고 종료 시 프로젝트 프론트·전용 Chrome/프로필을 정리했다. 볼륨/worktree 보존. 실제 계정/DB 전체 시연·Gmail은 여전히 미완료다. 다음은 사람인 승인과 독립적으로 Google 실제 로그인/저장 연결이 준비됐는지 확인해 전체 흐름을 검증하는 단계다. 무료 Gemini 프로젝트 확인 대기는 유지한다.

## 2026-12-28 최신 상태 — 여기서 재개

- 현재 브랜치 `test/progress-planning-browser-integration`, [초안 PR #29](https://github.com/dongjun1580/apply-track/pull/29), base=`test/submission-browser-integration` (#28). 검증/시연 문서 커밋 `97279b6` push 완료. 아래 #28 현재 브랜치 설명은 이전 상태다.

- 2026-12-28 F05 전형/계획 검증: `scripts/check-progress-browser.mjs`14조건·`check-planning-browser.mjs`14조건 각각 PASS/FAIL0/종료0. Cursor Grok 4.7 작업 두 개를 별도 worktree에서 병렬 실행했고 통합 담당이 검토·종료 처리 보완·미저장 타 영역 입력 보존/제거 취소 조건을 추가했다. 최종 예상 밖 API·미처리 요청0. 모든 API는 합성이며 실제 Google/DB/외부 호출 검증이 아니다. 제품/의존성 변경 없음, 기존234개/378개·빌드 재실행 없음. 컨테이너·전용 Chrome/프로필 종료, 볼륨/worktree 보존.
- [시연 검증 범위](demo-validation.md)에 목록20·직접 초안19·제출16·전형14·계획14 및 기존 생성 동의64/붙여넣기11의 개별 검증 이력을 정리했다. 실제 계정·DB로 이어지는 전체 시연 및 F03/F04 Gmail은 미완료다. 다음은 실제 연결이 필요한 항목과 남은 MVP 범위를 이 문서 기준으로 확인하는 단계이며 합성 검사를 실제 연결 완료로 표시하지 않는다.

- 현재 브랜치 `test/submission-browser-integration`, [초안 PR #28](https://github.com/dongjun1580/apply-track/pull/28), base=`test/letter-workflow-browser-integration` (#27). 검증 커밋 `d7f5c1d` push 완료. 아래 #27 현재 브랜치 설명은 이전 상태다.

- 2026-12-28 F05 제출 검증 추가: `scripts/check-submission-browser.mjs` Chrome16조건 PASS/FAIL0. 제출 확인/미래일 차단→정확한 지원 완료 기록→현재와 별개인 제출 당시 공고→옛 이력서 버전 선택/확인 재설정/400 뒤 동일 키 재시도→확정 자기소개서만 연결→읽기 전용 열람/두 역할 재조회 보존을 검증했다. Cursor Grok 4.7 초안을 별도 worktree에서 회수하고 통합 담당이 보강·실행했다. 다운로드는 href만 검사, 모든 API는 합성으로 실제 로그인/DB/파일 다운로드/사이트 제출/AI는 검증하지 않았다. 제품/의존성 변경 없음, 기존234개/378개·빌드 재실행 없음. 컨테이너·전용 Chrome/프로필 종료, 볼륨/worktree 보존.
- 다음은 F05의 남은 전형·일정·할 일 화면과 기존 부분 검증을 대조해 전체 시연 범위를 정리하는 작업이다. 실제 Google·사람인·무료 Gemini 연결은 외부 설정/승인 확인 뒤 별도 검증하며, B01/B02는 후속 범위로 유지한다.

- 현재 브랜치 `test/letter-workflow-browser-integration`, [초안 PR #27](https://github.com/dongjun1580/apply-track/pull/27), base=`test/application-list-browser-integration` (#26). 구현/검증 커밋 `bc90c74` push 완료. 아래 #26 현재 브랜치 설명은 이전 상태다.

- 2026-12-28 F05 일부 추가: `scripts/check-letter-workflow-browser.mjs` Chrome19조건 PASS/FAIL0. 문항 확인 저장→직접 초안→답변 중간 저장/새로고침→두 확인과 편집 초기화/빈 답변·초과 차단→확정→문항·전체 복사/실패 시 대체 글→확정본 새로고침을 연결했다. 확정 후에도 PREPARING이며 실제 제출은 하지 않는다. Cursor Grok 4.7 초안을 분리 worktree에서 회수해 검토했고 취소된 조회를 Chrome 취소 이벤트와 대조하도록 보완했다. 모든 API·클립보드는 합성 구현, 실제 로그인/DB/AI/OS 클립보드 검증은 아니다. 제품/의존성 변경 없음, 기존234개/378개와 빌드 재실행 없음. 프로젝트 컨테이너·전용 Chrome/프로필 정리 완료.
- 외부 설정 없는 다음 독립 검증 후보는 실제 제출 확인 화면과 제출본 연결/열람의 브라우저 흐름이다. 무료 Gemini 프로젝트 확인 대기 상태와 B01/B02 후속 범위는 유지한다.

- 현재 작업 브랜치 `test/application-list-browser-integration`, [초안 PR #26](https://github.com/dongjun1580/apply-track/pull/26), base=`feature/gemini-reviewed-transmission` (#25). 목록 검증 커밋 `93a6a5c` push 완료. 아래 #25 현재 브랜치 설명은 이전 작업 상태다.

### 현재: 검토 전송문·무료 Gemini 구현 (F08)

- 2026-12-28 F05 일부: 새 `scripts/check-application-list-browser.mjs`로 지원 목록 Chrome20조건 PASS/FAIL0. 한국 시각 고정 합성 API에서 마감 빨강/주황의 계산된 CSS, 지난 당일 시각/남은 시각 구분, 상태·마감·정렬·페이지 요청과 새로고침 복원, 빈 결과·401·503/재시도·잘못된 응답/주소 차단, 쓰기0건을 검증했다. Cursor의 Grok 4.7 초안을 별도 `test/application-list-browser` worktree에서 회수하고 통합 검토했다. 제품 코드/의존성 변경 없음, 기존234개/378개와 빌드는 재실행하지 않았다. 컨테이너·전용 Chrome 종료. F05 전체/실제 로그인·공급자 호출은 미완료다.
- 외부 설정 없는 다음 독립 검증 후보는 준비 화면에서 문항 확인→직접 초안 저장→확정/복사→제출본 열람의 브라우저 연결이다. 실제 Gemini 단독 합성1건은 무료 프로젝트 확인 뒤 실행하며 Google 로그인은 필요 없다.

- 2026-12-28 전송문 편집 보존 수정: 같은 추출 ID/문서 버전/검토 revision·공고·문항이면 개인정보 가림·수동 편집을 유지한다. 확정 개인정보 오류·정책 재확인·목록 페이지 이동으로 원문을 다시 덮지 않는다. 원본이 실제 변경되거나 명시적으로 다시 불러오면 재구성하고 확인은 다시 받는다. 응답 불명 요청의 고정 본문/키는 유지한다.
- 이번 Cursor 실행의 실제 모델은 `Grok 4.7 256K High`였으며 별도 `review/reviewed-transmission-ux` worktree에서 리뷰·수정 초안을 작성했다. 통합 담당이 변경을 검토하고 회귀 검증을 맡았다. 수정 전 Chrome 새3조건 실패를 재현했고 수정 후 전체64조건 PASS/FAIL0. 실제 Gemini 생성은 호출하지 않았다. 무료 계정 확인 대기 상태는 유지한다.
- 프론트 전체234개 PASS 후 테스트 전역 선언 lint 오류를 수정했다. 관련6개 재실행 및 lint/typecheck/build PASS. 백엔드 변경이 없어 기존378개는 재실행하지 않았다. 테스트 컨테이너·전용 Chrome 종료, 볼륨/worktree 보존. 다음은 무료 프로젝트 확인 후 기존 API 단독 합성1건 검증이며 Google 로그인 없이 가능하다.

- 2026-12-28 API 단독 실행기 추가: `python scripts/check-gemini-api.py`는 오프라인 사전 점검만 한다. 실제 한 번 요청은 `--generate-once`와 활성/무료확인 설정이 모두 필요하다. 고정 합성 자료만 전송하고 배타적 시도 기록으로 중복/실행 중 재요청/불명 결과 재요청을 막는다. 키·원문·응답 JSON은 출력하지 않으며 성공 후보만 ignored `.local/gemini-api-smoke-answer.txt`에 저장한다. API 단독 검사라 Google 로그인이 필요 없다. 앱 전체 흐름은 별도다.
- 실행기 검증18개(가짜 전송·임시 환경, 실패/오류/스킵0) 통과. 로컬 실제 사전 점검은 키 있음/활성false/무료확인false/readyfalse/생성요청false였다. 실행 전후 시도·결과 파일 모두 없음. 실제 generateContent는 아직 호출하지 않았고 무료 프로젝트 확인 답변을 기다린다. 기존 백엔드378개 검증은 다시 실행하지 않았다. [명령과 범위](gemini-api-smoke.md)를 따른다.

- 2026-12-28 최종 전체 검증 완료: 현재 소스로 백엔드378개(실패/오류/스킵0), test/bootJar 성공6분30초. test는 실제 재실행했고 bootJar는 소스 변경 없어 UP-TO-DATE였다. 아래 과거 부분 재검증 범위를 이 결과가 대체한다. 업무23테이블0행과 프로젝트 컨테이너 중단을 확인했다. 로그는 로컬 `.local/gemini-complete-regression.log`.
- API 단독 합성 요청 [JSON](fixtures/gemini-live-request.json)과 [검증 절차](gemini-api-smoke.md)를 Cursor 초안 검토 후 통합했다. 공백 정책을 실제 앱의 INCLUDED로 맞추고 JSON/내부 payload/schema/메타데이터 부재를 검사했다. 이 준비에는 실제 생성 호출이 없다. 기존 키는 인증 조회200/로컬 설정 완료지만 무료 프로젝트 여부 답변 대기 상태로 Gemini 활성/무료확인=false를 유지한다. 무료 상태 확인 후 합성 요청 한 번이 남았다. API 단독 검증에는 Google 로그인 값이 필요 없다.

- 2026-12-28 키 사용 지시: 사용자가 대화에 제공한 기존 키를 그대로 쓰라고 명시했다. 이전의 재발급 권고로 작업을 막지 않고 숨김 입력으로 읽기 전용 GetModel 조회를 수행해 HTTP200/선택 모델 조회 성공을 확인했다. 비교 검사에서 키 없음403/가짜 키400이므로 제공 키 인증이 확인됐다. 키 원문 없이 결과만 기록하고 ignored 로컬 `.env`의 GEMINI_API_KEY에 설정했다. 코드·커밋·프로젝트 로그·Cursor에 비밀값을 넣지 않았다.
- 글 생성이나 개인 문서 전송은 아직 없다. 무료 프로젝트 여부는 키 인증으로 알 수 없어서 사용자에게 Free/결제 미연결 여부를 질문했다. 응답 전까지 Gemini 활성·무료확인 플래그는 false로 유지하며 유료 추론을 시작하지 않는다. Gemini API 단독 검증에는 Google 로그인 설정이 필요 없고, 실제 앱 로그인/문서 업로드의 전체 검증에만 별도로 필요하다. 이 최신 지시/결과가 아래 미설정·키 미사용 기록보다 우선한다.

- 2026-12-28 실제 연결 준비 점검: Gemini 키/활성/무료 프로젝트 확인과 Google ID/시크릿이 로컬 `.env`·실행 환경 모두 미설정임을 값 없이 확인했다. 로컬 `.env`에 누락된 Gemini3항목·Google3항목을 추가했다(키/ID/시크릿은 빈칸, Gemini 두 플래그는 false, 로그인 리디렉션은 기존 합의 localhost8080). 기존 값은 변경하지 않았고 `.env`는 git ignored로 커밋하지 않는다. 새 비밀값을 사용자가 로컬에 입력하기 전에는 실제 로그인/모델 호출을 진행할 수 없다. 컨테이너는 중단 상태이며 기능 코드 변경·불필요한 테스트 재실행은 하지 않았다.

- 현재 `feature/gemini-reviewed-transmission`, base=`feature/openai-letter-generation`, [초안 PR #25](https://github.com/dongjun1580/apply-track/pull/25). 사용자가 원본 보존→개인정보·기밀 제거→사용자 확인→무료 Gemini 수정 흐름을 승인했다. [계약](gemini-reviewed-transmission-contract.md)·[검증 기록](gemini-reviewed-transmission-validation.md)·[실제 연결 순서](gemini-live-verification.md)를 따른다. 아래 OpenAI/Groq 설명은 이전 기록이며 유료 자동 전환은 없다.
- 전송문은 원본 파일/추출을 바꾸지 않고 별도로 편집한다. 이메일·전화·주민등록번호의 가림 제안을 제공하고 이름·주소·생년월일·식별 경력·기밀은 직접 제거하도록 안내한다. 편집/선택/문항/정책 변경 시 확인을 초기화한다. 자동 익명화는 보장하지 않는다.
- V18은 기존 생성 작업에 불변 `reviewed_transmission_text`만 추가한다. 요청 지문에 정확한 글/확인을 결합하고, 예전 nullable 요청 지문은 유지한다. 응답 불명 재전송은 같은 글/키를 보존하고 같은 키의 다른 글은 거절한다. 작업 상세에서 기록된 전송문을 볼 수 있다. 기존 수동/확정/제출본과 원본4테이블 보존을 검증했다.
- 기본 제공자는 `Google Gemini`/`gemini-3.5-flash-lite`/`gemini-free-v1`이다. JDK HttpClient/Jackson을 유지하며 Gemini는 검토문과 문항 연결 번호/제한만 받는다. 원래 파일/본문/메타데이터는 별도로 보내지 않는다. 무료 계정 확인·키·활성 플래그가 모두 필요하고 OpenAI 키/플래그로 자동 대체하지 않는다. 무료 계정 확인은 운영자 확인값이며 앱이 Google 결제 상태를 검증하지 않는다.
- 검증: 프론트232개/lint/typecheck/build PASS. 최초 백엔드 전체376개 중375개 PASS/미설정 오류 순서1건을 수정했다. 최종 관련60개 검증 중59개 PASS, 추가 통합 테스트의 요청 JSON 조립 오류1건을 고친 뒤 해당1개를 재실행해 PASS/bootJar 성공(1분37초). 최종 전체 회귀를 한 번 더 실행한 결과라고 합산하지 않는다. Chrome 합성 API61조건, 서버 미인증HTTP78조건/readiness UP/health200/홈HTML200 PASS. V17→V18 모든 기존 행 보존/필수·불변 전송문 probe PASS/ROLLBACK.
- 종료 시 V18 success·업무23테이블0행, 프로젝트3컨테이너 중단, 전용 Chrome/프로필 없음. 볼륨/worktree 보존, main 병합·배포 없음. Cursor 기본WSL 오류를 Debian 지정으로 해결했고 UI/브라우저 초안을 검토·통합했다. core는 Cursor 수정 없는 종료 후 native 구현, HTTP Cursor 리뷰 결과는 미회수지만 root가 코드/실행 검증했다. 실행 중 담당 CLI는 없다.
- 대화에 노출된 키는 저장/사용/전달하지 않았다. 실제 Google 로그인·새 Gemini 키·무료 계정 접근·모델 품질은 미검증이다. 다음은 새 키를 로컬 비공개 환경에 설정하고 무료 프로젝트를 확인한 뒤 합성1건을 실제로 호출하는 것이다. 개인 문서 원문을 그대로 보내지 않는다. 복잡한 문서 편집기·채용 사이트 자동 제출·Gmail은 기존 후속 범위다.

### 직전: OpenAI 연결·지속 예산 구현 (F08)

- 최신 공급자 선택: 사용자는 **Gemini 무료 API**를 선택했다. Groq 추천은 채택하지 않았다. Gemini 연결은 아직 미구현이며 기존 유료 OpenAI는 계속 비활성이다. 무료 한도 소진 시 중단하고 유료 자동 전환은 하지 않는다. 키로 제시한 값이 대화에 노출돼 폐기/재발급을 안내했으며 해당 값은 파일·명령·Cursor·외부 호출에 전달하지 않았다. 키의 유효성도 확인하지 않았다.
- Gemini 무료 조건: [공식 약관](https://ai.google.dev/gemini-api/terms)의 Unpaid Services는 입력/출력을 제품 개선에 사용하고 사람 검토가 가능하며 개인정보·민감·기밀정보를 제출하지 말라고 명시한다. 따라서 실제 이력서/자기소개서 원문 전송은 진행하지 않는다. 새 키는 사용자 로컬 비밀 설정에만 저장하고, 무료 계정/결제 연결 여부 및 비식별 입력 범위·정책 안내를 먼저 정한 뒤 합성 자료로 연결한다. 단순히 키를 발급했다는 사실로 무료 청구를 보장하지 않는다.

- 최신 사용자 선호: 자기소개서 수정은 **무료 API 사용**을 원한다. 기존 유료 OpenAI 활성화/실호출은 보류하며 이전 월$5 제안보다 이 비용 선호를 우선한다. 무료 한도 소진 시 중단하고 유료 API로 자동 전환하지 않는 방향이다. 공급자/모델 전환은 아직 미선정·미구현이며 기존 어댑터는 비활성 상태다.
- 무료 후보 조사(공식 문서,2026-12-27): [Groq 무료 한도](https://console.groq.com/docs/rate-limits)와 [데이터 보관](https://console.groq.com/docs/your-data)을 확인했다. 무료 계정에도 횟수/토큰 제한과 예외 로그 보관이 있다. Gemini도 [무료 tier](https://ai.google.dev/gemini-api/docs/pricing)가 있으나 무료 입력/출력의 제품 개선 사용 조건 때문에 실제 개인 문서 전송 전 검토가 필요하다. Groq를 우선 후보로 추천하되 한국어 품질·긴 입력·계정별 한도·전송 동의는 아직 검증하지 않았다. 무료 API도 해당 공급자 키가 필요하다.

- 후속 진행(2026-12-27): 최종 전체 백엔드368개(실패/오류/스킵0), test/bootJar 성공(6분16초). 아래 이전 부분 검증 범위를 대체한다. 실행 후 업무23테이블0행, 컨테이너 중단 확인. OpenAI·Google 설정은 로컬 `.env`와 프로세스 환경 모두 미설정이며 실제 로그인/유료 호출은 진행하지 않았다. 사용자의 API 키 개념 질문에 서비스용 비밀 인증키와 별도 API 과금 체계를 설명했다. 키 발급/유료 호출을 완료로 간주하지 않는다.
- [실제 검증 준비 문서](openai-live-verification.md)에 합성 이력서·자기소개서·공고·문항과 한 번 호출/불명 시 중단/사용자 검토 후 가져오기 절차를 준비했다. 로컬 `.local/openai-live/synthetic-resume.docx`, `synthetic-cover-letter.docx`는 ZIP/XML 본문 일치만 확인했으며 실제 업로드·추출은 미검증이다. 개인 정보 없이 만든 파일이며 커밋하지 않는다. 지금은 키 없이 개발 가능하고, 실제 연결이 필요할 때 로컬 자격 증명을 설정한다.

- 현재 `feature/openai-letter-generation`, base=`feature/generation-consent-binding`, [초안 PR #24](https://github.com/dongjun1580/apply-track/pull/24). 사용자가 OpenAI GPT-5.4 mini·앱 월$5 제안에 진행을 요청해 승인받았다. 아래 이전의 공급자 미승인 설명보다 이 기록을 우선한다. [연결 계약](openai-letter-integration-contract.md)·[검증 기록](openai-letter-validation.md) 참조.
- 기존 JDK HttpClient/Jackson/PG로 고정 Responses 어댑터를 구현했다. 모델 `gpt-5.4-mini-2026-03-17`, 정책 `openai-letter-v1`, `store:false`, 도구/검색/파일 업로드 없음. 문항 ID enum·엄격한 JSON·한국어 답변 지시, 사용량 정산 후 후보 검증을 적용했다. 사용자 검토/가져오기와 실제 사이트 수동 제출은 유지한다.
- V17의 월/예약2테이블은 UTC 앱 전체 월$5·호출당$0.10 사전 예약과 HELD/SETTLED를 처리한다. 예약 초과 실사용은 전액 계산하고 해당 월 새 호출을 차단한다. 불명 응답은 비용을 보존하고 자동 재호출하지 않는다. 가격 스냅샷·정확한 소유자 FK·작업당 단일 예약·짧은 독립 트랜잭션을 사용한다. 앱 계산값은 공급자 청구 상한이 아니다.
- Cursor에 예산/core·HTTP·UI 초안을 분담한 뒤 통합 검토했다. 초기 중복 초안의 중복 catch/validator와 누락 import, 호출당 오류의 테스트 기대값을 수정했다. 프론트223개/lint/typecheck/build 통과. 최초 백엔드 전체361개 중360개 통과/1개 기대코드 오류를 수정한 후 최종 관련30개(HTTP20+PG7+정책3)와 bootJar를 통과했다. 전체368개를 최종 소스로 재실행했다는 뜻은 아니다. Chrome 합성 API 검증43조건·붙여넣기11조건 통과. 실제 모델 호출 검증이 아니다.
- 독립 V16→V17 probe에서 기존 모든 테이블 행 보존·새 제약을 검증하고 ROLLBACK했다. 실제 PG V17 success·업무23테이블0행을 확인했다. 서버 HTTP78조건/readiness/health/홈HTML 통과. 종료 점검은 검증 기록에 갱신한다.
- 실제 OpenAI 키는 미설정이다. 기존 비공개 `.env`를 수정하지 않았고 유료/외부 모델 호출은 없다. 다음은 [개발 설정](development.md)에 따라 로컬 키·명시적 활성화 후 비민감 합성1건의 실제 모델 접근/품질/요금 확인이다. 키를 채팅/커밋/Cursor에 보내지 않는다. Google·사람인 실제 연결 확인은 여전히 별도이며 사람인 승인 대기 상태를 발급 중단으로 단정하지 않는다.
- 종료 시 프로젝트 컨테이너를 중단하고 볼륨/worktree를 보존한다. main 병합·배포는 하지 않는다. Cursor 예상 이용 기한은2027-01-08~09로 전달받았으나 실제 계정 만료는 미확정이다.

### 직전: 생성 전송 대상 동의 결합 완료 (F08)

- 현재 `feature/generation-consent-binding`, base=`feature/pasted-posting-import`, [초안 PR #23](https://github.com/dongjun1580/apply-track/pull/23). [전송 대상 계약](generation-consent-binding-contract.md)·[검증](generation-consent-binding-validation.md)이 기준이다. 실제 AI 제공자/SDK/외부 호출/비용은 없다.
- 새 생성·실패 재요청은 화면 capability에서 확인한 `expectedProviderName`/`expectedModelName`을 보내며 현재 이름과 다르면409 `GENERATION_POLICY_CHANGED`/행 없음으로 거절한다. 이전 body는 저장 결과 재조회용으로 허용하며 대상이 제공되면 저장된 이름과도 비교한다. 기존 지문·V16·과거 행·가져오기를 유지한다. 명시적 null/다른 JSON 타입은 웹 어댑터 JsonNode로 누락과 구분하고 내부에는 문자열만 전달한다.
- 두 화면은 409 뒤 고정 요청·동의와 capability를 초기화하고, 문서 선택은 보존한다. 명시적 대상 재조회 뒤 다시 확인받는다. 전체 재조회와 대상 재조회가 경합해도 오래된 응답은 무시한다. 응답 유실은 이전 body/키를 새 대상에 맞춰 바꾸지 않고 그대로 재시도한다.
- 검증: 전체 백엔드338건(실패/오류/스킵0)/bootJar, 프론트218건(실패/취소/스킵0)/lint/typecheck/build 통과. 관련 서버30건은 전체에 포함. 실제 Chrome에서 합성 API 동의 흐름20조건·기존 붙여넣기11조건, 미인증HTTP78조건/readiness/health/홈HTML 통과. 모델 품질·실로그인·실제 지원 저장 클릭 검증이 아니다.
- 종료 시 V16·업무21테이블0행, 전용 Chrome/프로필 정리·backend/frontend/db 중단을 확인했다. 볼륨/worktree 보존, main 병합·배포 없음. 보조 담당이 사용량 한도로 종료됐지만 Cursor가 완료한 파일을 루트에서 검토/통합했고, 남은 브라우저 검사는 별도 Cursor CLI 결과를 검토·실행했다. 실행 중 CLI/검사는 없다.
- 다음 결정 자료는 [실제 AI 도입안](ai-provider-proposal.md)이다. OpenAI Responses + GPT-5.4 mini 스냅샷·앱 월예산$5/호출예약$0.10·출력8000토큰을 **제안**했으며 승인/구현/키 설정/실제 호출은 하지 않았다. API는 ChatGPT와 별도 청구이며 이력서·자소서 텍스트가 외부로 전송되므로 제공자/보관 정책/예산 결정을 먼저 받는다. 계정별 접근·비용/토큰 사전 예약·데이터 정책 버전·키 없는 비활성 상태를 구현한 뒤 합성 호출부터 검증해야 한다. 실제 원문은 채팅/저장소에 키와 함께 넣지 않는다.

### 직전: 공고 본문 붙여넣기 완료 (F06)

- 직전 통합은 `feature/pasted-posting-import`, base=`feature/ai-letter-generation`, [초안 PR #22](https://github.com/dongjun1580/apply-track/pull/22). 사용자가 사람인 API 신청 후 승인을 대기 중이라고 확인했다. 발급 중단으로 단정하지 않으며 기존 사람인 조회 어댑터는 유지한다.
- `/applications/new`에 API 없는 본문 입력→로컬 후보 미리보기→원문 확인·필드 선택→반영을 추가했다. 본문 전체를 상세 업무 후보로 보존하고 명확한 회사/제목/자격/마감 라벨만 분리한다. 중복·애매한 값은 비워두고 시간 포함 마감은 날짜로 잘라내지 않는다.20000 UTF-16자 초과는 오류, 기존 값을 바꾸면 확인을 받는다. 본문 편집은 이전 미리보기와 API 요청 세대를 무효화한다.
- 현재 화면 메모리에서만 파싱하며 localStorage·외부 AI/API·새 서버·DB·패키지는 없다. 사용자가 반영한 필드를 기존 로그인·준비 중 저장 흐름으로 저장한다. 원문 확인 전에는 편집란을 바꾸지 않고, 빈 후보/선택 안 한 항목/UNKNOWN 마감은 기존 값을 보존한다.
- 검증: 프론트 전체214건(실패/취소/스킵0)/lint/typecheck/build, 실제 Chrome11조건, 관련HTTP64조건/readiness/health/홈HTML 통과. 파서·선택 반영21건은 전체에 포함. 브라우저는 격리 프로필로 확인/취소·20001자·HTML 비실행·비로그인 저장 차단·사람인 조회0회를 확인했다. 초기 자동 검사의 화면 준비 전 입력 문제를 로그인 상태 효과 완료 대기로 보완했다. [계약](pasted-posting-contract.md)·[검증](pasted-posting-validation.md) 참조.
- 백엔드 수정은 없고 직전334건 결과를 이번 재실행으로 계산하지 않는다. 실제 로그인·저장 클릭·사람인 승인/키·실공고 조회·AI 정리는 이번에 검증하지 않았다. 종료 시 업무21테이블0행, 전용 브라우저/프로필 정리, 프로젝트3컨테이너 중단을 확인했다. 볼륨/worktree 보존, CLI·검사 실행 없음, main 병합/배포 없음.
- 다음은 실제 AI 공급자/모델·정책·예산/전송 동의 계약과 어댑터 연결이다. Google 실로그인·사람인 승인 후 실조회는 독립 검증 가능하다. 붙여넣기는 의미 요약 AI가 아닌 명확한 라벨 정리이며, 라벨 없는 회사/제목은 사용자가 입력한다. Cursor 파서·화면·검사 초안을 통합 검토했고 개인 자료/키는 전달하지 않았다.

### 직전: 공급자 중립 AI 생성 내부 흐름 완료 (F08)

- 직전 통합은 `feature/ai-letter-generation`, base=`design/ai-letter-generation`, [초안 PR #21](https://github.com/dongjun1580/apply-track/pull/21). 공급자 중립 생성 작업·후보 검토·명시적 새 AI 초안 가져오기를 구현했다. [계약](ai-letter-generation-contract.md)·[검증](ai-letter-generation-validation.md)이 기준이며 실제 모델 호출·SDK·외부 전송·비용은 없다. 새 요청은 미구성503/행 없음, 기존 성공 후보 가져오기는 가능하다.
- V16은 생성 작업/입력/문항/답변4테이블과 정확한 추출 출처 FK, AI origin/생성 계보를 둔다. 입력은 현재 선택한 RESUME+COVER_LETTER의 정확 버전·검토 추출·확인 문항·공고·지원/준비 revision이다. 작업 성공은 후보일 뿐이고, 현재 입력이 일치하는 PREPARING에서 가져오기201/동일 명령200으로 새 AI DRAFT를 만든다. 기존 수동·확정·제출본과 부모 revision은 유지하며 AI fork는 출처를 보존한다.
- DISPATCHED는 호출 전 커밋한다. 호출 후 응답 유실은 OUTCOME_UNKNOWN으로 남겨 자동 재호출하지 않고, 실제 호출이 끝나지 않으면 다음 호출을 받지 않는다. token/세대/유효 lease의 CAS와 미전송 최대3회 복구를 검사했다. 저장한 제공자/모델과 현재 구성이 달라지면 전송 전 거절한다.
- 12월22일 코드 검증: 전체 백엔드334건(실패/오류/스킵0)/bootJar, 프론트193건(실패/취소/스킵0)/lint/typecheck/build 통과. 생성 관련26건은 전체에 포함된다. 독립 V15→V16 보존·제약5그룹 PASS 후 전체 롤백.12월27일 중단 작업 재개 후 완료 로그/XML을 확인하고 실행HTTP332조건(생성32+기존300)/readiness/health/홈HTML을 통과했다. 전체 코드 검사를27일 다시 실행했다고 기록하지 않는다.
- 실제 PG Flyway1~16 success·업무21테이블0행 확인. 최초 새 API 검사에서 중복 테스트 빈·CSRF 값의 쿼리 오인을 수정했고 전체 회귀를 통과했다. 프론트 린트·타입 오류와 후보 공개 JSON을 통합 보완했다. Cursor 서버/화면 구현과 별도 worker 검토를 통합했으며 개인 키트·비밀 설정은 CLI에 전달하지 않았다.
- 다음은 실제 AI 공급자/모델·보관/학습 정책·키·호출당/월 예산 결정과 어댑터 연결이다. **화면에서 확인한 제공자/모델과 POST 동의를 정책 식별자로 결합하고 구성 변경 시 재동의를 요구하는 계약을 실제 연결 전에 추가해야 한다.** 현재 `letter-generation-v1`은 내부 검사용이며 운영 제공자는 없다. Google/사람인 실제 연결·로그인 브라우저·클립보드·AI 품질·Gmail은 미검증/후속이다. 복잡한 편집기·사이트 자동 제출은 backlog에 유지한다.
- 종료: backend/frontend/db 중단, 볼륨/worktree 보존. 실행 중 테스트/CLI 없음. main 병합·배포 없음. Cursor 이용 가능 예상은 기존 기록의2027-01-08~09이며 실제 만료를 확인한 것은 아니다. 다음에도 독립 작업의 병렬 가능 범위를 먼저 안내하고 Cursor 사용 가능 여부를 확인한다.

## 2026-12-22 이전 설계·진행 기록

아래는 과거 시점의 기록이다. 위 최신 상태의 구현·검증 결과를 우선한다.

### AI 자기소개서 수정안 생성·검토 설계 정리 (2026-12-22, 미구현)

- 현재 `design/ai-letter-generation`, base=`feature/capture-history`, [초안 PR #20](https://github.com/dongjun1580/apply-track/pull/20). [AI 계약 제안](ai-letter-generation-contract.md)을 Cursor 초안과 기존 포트/DDL·문서 검토·확정/제출 불변 대조 후 정리했다. 이력 구현은 아래 PR19가 기준이다. README도 실제 구현/미구현을 구분하도록 갱신했다.
- 검토된 정확 문서 버전/추출과 확인 문항·공고·두 부모 revision·전송 동의를 고정한다. content_extraction 큐를 억지로 확장하지 않고 별도 생성 작업/입력 FK를 제안한다. 모델 성공은 불변 후보이며, 사용자 가져오기 시 PREPARING과 입력 일치를 확인해 기존 편지 테이블에 새 AI DRAFT를 만든다. 기존 수동/확정/제출본을 덮지 않는다. 늦은 결과는 작업 이력으로만 남기며 지원 완료는 조회만 허용한다.
- DISPATCHED 이후 응답 유실/시간 초과는 OUTCOME_UNKNOWN으로 두고 자동 재호출하지 않는다. DB 요청 키/lease가 외부 중복 비용을 보장하지 않음을 명시했다. 공급자/모델·데이터 정책·키·호출당/월 예산은 실제 연결 전에 구체적으로 확인한다.
- 설계/문서 검증만 수행했다. AI 코드·DDL·SDK 설치·실제 모델 호출/외부 전송/과금은 하지 않았다. 역할 두 개 요구, 입력/시간 한도·상태/오류/경로는 제안이며 실제 구현 착수 시 정확한 JSON/마이그레이션·공급자별 한도를 고정한다. 기존308/182/HTTP300은 이력 포함 제품 검증이며 AI 모델 검증이 아니다.
- 다음은 키 없이도 가능한 공급자 중립 출력 포트·지속 작업/미구성503·후보 검토/명시적 가져오기 흐름이다. 정확한 API/DDL과 비용 불확실 상태 계약을 고정한 뒤 서버 작업·제공자 미구성 어댑터/스텁·화면을 병렬 구현할 수 있다. 실제 공급자 도입안/키 설정·Google/사람인 실제 연결 점검도 독립 항목이다. 현재 모든 검사·CLI·프로젝트 컨테이너는 중단했고 볼륨/worktree를 보존했다. main 병합·배포 없음.

### F07 판독 이력 재탐색 구현·검증 완료 (2026-12-22)

- `feature/capture-history`, base=`feature/capture-ocr`, [초안 PR #19](https://github.com/dongjun1580/apply-track/pull/19). [이력 계약](capture-history-contract.md)과 [최종 검증](capture-history-validation.md)이 현재 기준이다. 지원 상세/준비→판독 이력에서 목록에서 제거한 캡처도 원본 다운로드·기존 작업/원문을 조회한다. 새 판독/재시도/문항 추가는 이력 화면에서 차단하며 기존 준비 화면은 유지한다.
- GET `/api/applications/{id}/preparation/capture-history`는 작업 있는 캡처 메타데이터만 페이지로 제공한다. 같은 캡처의 여러 작업을 중복 나열하지 않고 원문을 목록에 싣지 않는다. 타인/휴지통404, 숨김/지원 완료/엔진 비활성에서도 읽기 허용. 서비스와 SQL의 부모 소유/비휴지통 검사를 적용했다. 기존 V15/파일/추출을 재사용하며 새 마이그레이션은 없다.
- Cursor API/UI/AI 계약을 먼저 병렬 배정했다. 초기 무출력 실행은 변경 파일 없이 종료하고 세션 문맥을 보존해 재지시했다. API와 AI 초안은 Cursor 결과를 검토했다. UI는 장시간 변경이 없어 종료하고 별도 구현 담당으로 전환했다. 루트가 한국어 UTF8 문자열·원본 다운로드 경로·인증/로딩/오래된 응답·정확UUID/응답 가드·readonly handler와 테스트를 검토·보완했다. 개인 키트/비밀 설정은 CLI에 전달하지 않았다.
- 최종 전체 백엔드308건(실패/오류/스킵0)/bootJar, 프론트182건(실패/취소/스킵0)/lint/typecheck/최종build, 실행HTTP300조건(이력23+기존OCR22+기존255)/readiness/홈HTML 통과. 실제 PG의 소유권·숨김/지원 완료/비활성·다중 작업 중복제거·페이지/동률순서·원문 미노출·읽기 전용 stamp를 확인했다. 실제 native OCR3건/가짜CLI13건도 전체 회귀에 포함했다.
- 첫 전체308건 중 기존 OCR2건이 실패했다. 반복 손자 생성/PID 덮어쓰기 경쟁을 단일 손자/원자 PID로 교정하고 descendant 준비 시간 예산을3초로 잡았다. 종료/후속호출 단언과8초 전체시간 검사는 유지했다. Docker 내장 init을 backend에 적용하고 실제 PID1/docker-init과 최종 전체 통과를 확인했다. 별도 프로그램·이미지/라이브러리 버전·서비스 추가는 없다.
- 종료: Flyway1~15 success·업무17테이블0행, backend/frontend/db 모두 중단. 볼륨/worktree 보존, CLI/테스트 실행 없음, main 병합/배포 없음. 실제 로그인 브라우저 조작은 미검증이다.
- 다음 독립 단위는 AI 수정안 생성의 공급자 중립 계약이다. 검토 초안804c8a0는 `design/ai-letter-contract`에 보관했고 다음 설계 PR에서 현재 코드와 구분해 연결한다. 실제 AI/SDK/외부 전송/키/요금은 아직 미연결이다. 공급자 선정 전에도 내부 작업/미구성503/검토 화면의 스텁 계약 구현은 가능하다. Google/사람인 실제 연결·Gmail·고급 편집기/자동 제출은 후속 유지.

### F07 캡처 OCR 첫 흐름 구현·검증 완료 (2026-12-21)

- 사용자 “다음 진행해”로 기존 backend 내부 Tesseract5.5.6 kor+eng 설치·구현을 승인했다. 같은 구성의 승인을 다시 묻지 않는다. 현재 `feature/capture-ocr`, base=`design/capture-ocr-integration`, [초안 PR #18](https://github.com/dongjun1580/apply-track/pull/18). [실제 구현 계약](capture-ocr-contract.md)이 과거 도입안을 대체한다.
- Cursor engine/API/parser/UI 네 범위를 별도 worktree로 구현하고 프로세스 종료 후속 리뷰, 실제 native 결합 테스트, 문서 담당을 추가했다. 루트가 SHA256 확보·이미지빌드·V15 수정/보존검증·생성자 주입·가용성 응답·개행/제어문자·UUID·종류별 지문·혼합 동시 quota를 검토·보완했다. 현재 CLI는 모두 종료했다.
- 최종 백엔드 전체306건(실패/오류/스킵0)/bootJar, 프론트179건(실패/취소/스킵0)/lint/typecheck/build 통과. 실제 native 결합3건과 가짜 CLI 어댑터13건을 구분한다. 실제 CLI5.5.6/Leptonica1.86.0/kor+eng, 합성 한국어·영어 PNG/JPG 및 흐림·작은 글씨·다단/1200만화소의 오인식·한계를 확인했다. 독립 V14→V15 검토 문서 스냅샷 보존/XOR/요청유일/정확문서FK/캡처다른파일FK 거부 후 롤백했다. 실제 서비스 HTTP277조건과 readiness·홈HTML 검증을 통과했다. [최종 검증 기록](capture-ocr-validation.md)이 실제 결과 기준이다.
- 생성자 주입, 종류별 요청 지문, 표시 제어문자/개행과 UUID 검증, 진행 중 가용성 조회, 타임아웃 뒤 최종 cleanup ACK 상태전환을 통합 검증에서 보완했다. 문서·캡처 동시 예약의 owner quota3과 worker lease를 검증했다. 과정의 실패는 최종 전체 회귀로 재검증했으며 기대값·자손 단언을 낮추지 않았다.
- 재개: [통합 체크포인트](checkpoints/integration.md)를 먼저 확인한다. 다음 독립 작업은 제거한 캡처의 판독 이력 UI 진입점과 실제 캡처 UX 점검, AI 자기소개서 수정안 생성의 공급자/계약 검토다. AI/Gmail·Google/사람인 실제 연결은 설정/키·실제 연결 검증이 필요하다. 최종 JAR로 재기동 후 캡처HTTP22조건과 readiness/홈HTML을 다시 확인했고 모든 프로젝트 컨테이너를 중단했다. 업무17테이블0행, Flyway1~15 성공을 확인했으며 볼륨/worktree를 보존했다. main 병합·배포 없음.
- 첫 흐름은 캡처 원문→미리보기→사용자 편집→로컬 미확인 문항→기존 PUT 저장/확인이다. 의미 후보 JSON·AI/Gmail은 미구현. 제거한 캡처 결과는 API로 보존하지만 현재 UI 재탐색 진입점은 없다. 실제 로그인 브라우저 조작·실제 사용자 캡처 정확도는 미검증이다.

### F07 캡처 OCR 도입안 준비 완료 당시 기록 (2026-12-21, 아래 확인 대기는 해소됨)

- 현재 브랜치 `design/capture-ocr-integration`, base=`feature/local-document-extraction`, [초안 PR #17](https://github.com/dongjun1580/apply-track/pull/17). [공통 도입안](capture-ocr-adoption-plan.md)이 이번 검토 기준이며 [실행 검토](ocr-runtime-review.md)·[연동 검토](ocr-flow-review.md)를 통합했다.
- 추천은 기존 backend 컨테이너 안의 Tesseract5.5.6 CLI와 고정 tessdata_fast kor+eng다. 호스트 설치·새 서비스·JNI는 추천하지 않는다. API 사용료·캡처 외부 전송이 없는 로컬 처리지만 CPU/RAM은 사용한다. 소스/모델 커밋 메타데이터를 확인했으며 실제 아티팩트 SHA256·native 의존성 목록·호환성·인식률은 설치 후 검증 대상이다.
- Cursor 2담당이 별도 worktree에서 런타임과 기존 작업/문항 흐름을 검토했고 모두 종료했다. 루트는 기존 코드·공식 자료 대조와 통합 문서를 작성했다. 설치·Dockerfile/코드/DDL 변경·제품 테스트·실제 OCR 실행은 하지 않았다. 기존 PDF/DOCX 검증 기록을 OCR 통과로 재사용하지 않는다.
- 다음: AGENTS의 새 실행 구성 설치 전 확인 규칙에 따라 구체적 도입안을 사용자에게 확인한다. 승인 후 엔진 빌드/한국어·영어 합성 이미지 smoke와 자원 측정 → V15·출력 포트/API 계약 고정 → 작업/API, OCR 어댑터, 준비 화면을 병렬 구현한다. 문항은 사용자 로컬 초안 반영과 기존 PUT 확인을 거쳐 저장하며 자동 확인하지 않는다.

### F07/F08 로컬 PDF/DOCX 내용 추출·미리보기·검토 완료 (2026-12-21)

- 통합 `feature/local-document-extraction`, base=`design/content-extraction`, [초안 PR #16](https://github.com/dongjun1580/apply-track/pull/16). 사용자에게 PDFBox3.0.8/POI6.0.1 도입안을 제시한 뒤 “다음 진행해”로 승인받아 설치·구현했다. [구현 계약](local-document-extraction-contract.md)이 실제 기준이다. 이번은 DOCUMENT_TEXT만이며 캡처 OCR·AI/Gmail·Tesseract/외부 전송은 미연결이다. 기존 automaticExtractionAvailable=false와 문항 직접 입력을 유지한다.
- 소유한 정확한 documentVersionId의 READY 원본으로 작업을 예약하고 상태·미리보기·사용자 검토를 제공한다. 숨긴 기본 문서/제출 전용 과거 버전도 허용한다. 기존 문서 교체/숨김·지원 휴지통/복구 후에도 고정한 옛 파일·추출·제출 참조를 유지한다. 문항·자기소개서/확정본·지원/준비/전체 revision은 추출·검토로 바꾸지 않는다. SUCCEEDED도 완전성을 뜻하지 않으며 LAYOUT_UNVERIFIED/OCR_NOT_PERFORMED와 UNVERIFIED를 표시한다. 검토는 명시적 사용자 확인일 뿐 AI/문항 적용이 아니다.
- V14는 content_extraction과 document_version의 정확 파일 식별 복합 유일키를 추가한다. FK가 소유자/문서/버전/정확한 파일, retryOf의 동일 원본을 강제한다. 같은 owner/kind/requestId 재전송은 비활성 검사보다 먼저 현재 작업을 반환한다. 새 행202/재전송200, 동일 키 다른 입력409. 같은 버전 미종료1개·소유자 미종료3개, 실패 재시도는 새 키/행과 retryOf로 연결하며 과거 결과를 덮지 않는다. 검토 metadata revision만 독립 증가·동일 완료 재전송 무변경.
- 기존 backend worker1/poll1초와 PostgreSQL 지속 큐, claimToken/세대·60초lease·최대3claim, 유효 lease CAS로 늦은 완료를 막는다. 파싱 동안 DB 잠금이 없고 재시작/만료 작업을 회복한다. 운영 applytrack.extraction.enabled=false는 새 예약/claim만 끄며 기존 조회/재전송 유지. 파서는 입력10MiB·PDF100페이지·본문100000 UTF-16자·DOCX해제40MiB/1000항목·중첩표10단계와 soft30초를 검사한다. hard CPU/메모리 종료를 보장하지 않는다. SDK 원문 진단 로그는 OFF, 안전한 실패 코드만 기록한다.
- 화면 `/document-versions/{versionId}/extractions`와 `/extractions/{id}` 및 BFF를 구현했다. 문서 현재/버전·준비 선택·초안 고정 입력·파일형 제출본에서 진입한다. letter형 제출본은 버전 링크가 없다. 폴링은 직전 요청 종료 뒤 예약/종료 시 중단, 미리보기 페이지 전환은 조회만 취소, 미해결 등록/실패 재시도 키는 유지한다. 검토 체크와 이미 저장한 revision을 늦은 조회가 되돌리지 않는다. 원문은 React 텍스트로만 표시한다. 실제 로그인 브라우저 조작은 미검증이다.
- Cursor 병렬: `H:/apply-track-extraction-api`/`feature/extraction-api`(작업/API/영속/worker·테스트), `H:/apply-track-extraction-parser`/`feature/extraction-parser`(PDFBox/POI 어댑터·합성 테스트), `H:/apply-track-extraction-ui`/`feature/extraction-ui`(Grok 화면/BFF·테스트). UI 오류 코드·검토 경합 후속 리뷰, 별도 `H:/apply-track-extraction-docs`/`docs/local-extraction` 문서 초안을 병행했다. 루트는 공유 포트/V14·의존성·diff 검토/불필요 원문 projection·중복 ZIP검사 제거·결합/마이그레이션/실행검증·기동 충돌/테스트 설정 보완·최종 기록을 담당했다. 모든 CLI는 종료했다.
- 최종 검증: 전체 백엔드279건(실패/오류/스킵0)/bootJar, 프론트168건(실패/취소/스킵0)/lint/typecheck/프로덕션 build 종료0. 실제 PDF/DOCX 파서 합성9건은 표·중첩·한국어DOCX·공백/개행·보호/무텍스트/손상·입력/페이지/본문/ZIP 한도·스트림 닫힘/시간 예산을 포함한다. 실제 PG는 동시 등록/요청 지문·소유권·정확 버전/숨김·quota·재시도·lease fencing/만료3회·검토 충돌/오버플로·미리보기 페이지를 검증했다.
- 실제 파서 결합: 합성 DOCX 업로드→기본 버전/문항/확정본/실제 제출 참조→옛 버전 추출 예약→새 파일 버전 추가·기본 문서 숨김→실제 로컬 파서→옛 내용 미리보기→사용자 검토/재전송→지원 휴지통/복구 뒤 옛 버전·확정본/제출 파일 원본 바이트 보존을 확인했다. 작업/API 단독 테스트의 가짜 파서 검증과 실제 SDK 검증을 구별했다.
- 검사 중 보완: 최초 compileTestJava의 잘못된 Consumer 생성자 참조를 수정했다. 다음279건 중159건은 기존 공고 추출과 문서 추출 Controller/Configuration 기본 빈이름 충돌로 기동 실패, 새 문서 컴포넌트명을 구분했다. 이후279건 중5건은 캐시 Spring 컨텍스트별 기본 pool10 누적으로 DB too many clients already가 되어 테스트 전용 pool최대4/min-idle0과 전체 테스트 자동poll 비활성/수동worker 실행을 적용했다. 운영 pool/DB 환경은 바꾸지 않았으며 수정 뒤 전체279건을 재검증했다.
- V13 데이터를 넣은 독립 임시 스키마에서 V14 적용 후 기존 지원 stamp·전형2·일정/할 일·확정본/제출 참조2 보존, 원본과 다른 같은 소유자 파일 거부·retry 원본 버전 불일치 거부·미종료 중복·상태/claim/검토 CHECK를 검증하고 롤백했다. 기본 DB Flyway V1~V14 success와 관련17개 테이블 fixture0을 확인했다. 실제 사용자 데이터 삭제는 하지 않았다.
- 런타임 HTTP: 새 추출33+일정/할 일60+전형32+관리30+목록26+초안/확정35+준비16+문서23+기존27=282조건, health/HTML 통과. 미인증 경로·쿼리/메서드·CSRF/Origin·1MiB 중계 제한 검사이며 Google 실로그인이나 브라우저 조작을 대신하지 않는다. 실제 사용자 문서 정확도·전체 성능/메모리 벤치마크·hard parser 격리는 별도다.
- 중단 후 재개: Docker 엔진을 다시 시작해 런타임 검사를 수행했다. 새 추출 보안 검사에는 형식이 맞는 생성/검토 본문을 사용하도록 보완했고, 개별 GET/POST의 불필요한 쿼리를 계약대로400으로 맞췄다. 변경 후 프론트168건/lint/typecheck/build와 새 추출33조건·health를 다시 통과했다. 기존249조건은 독립 경로 회귀 검사로 통과했다.
- 종료 상태: backend/frontend/db 모두 중단, 볼륨/worktree 보존, 실행 중 검사·Cursor CLI 없음. main 병합·배포는 수행하지 않았다.
- 다음은 PNG/JPEG 문항 캡처의 실제 OCR 엔진 선택·연결이다. 무료 로컬 Tesseract(새 바이너리/한국어 데이터·환경)와 외부 OCR/비전(키/전송/비용) 도입안을 구체적으로 비교·확인한 뒤 기존 캡처 판독 설계에 연결한다. 키가 준비되면 Google/사람인 실제 연동 검증을 병행할 수 있다. AI 맞춤 생성·Gmail 승인 반영·고급 편집기/자동 제출(B01/B02)은 후속 유지하며 전체 MVP 완료로 표시하지 않는다.

### F07/F08 문서 내용 추출·캡처 판독 설계 완료 / 구현 전 (2026-12-21)

- 작업 브랜치 `design/content-extraction`, base=`feature/manual-schedules-tasks`, [초안 PR #15](https://github.com/dongjun1580/apply-track/pull/15). [통합 설계](content-extraction-plan.md)가 공통 기준이며 [문서 추출 검토](document-extraction-design.md)·[캡처 판독 검토](capture-recognition-design.md)는 세부 검토안이다. 코드·DDL·의존성 설치·서비스 실행·OCR/AI 호출은 하지 않았다. 설계 완료를 제품 기능 완료로 표시하지 않는다.
- 다음 첫 구현 단위는 정확한 PDF/DOCX 문서 버전의 **로컬 텍스트 추출→지속 작업/상태 조회→미리보기·사용자 검토**다. 기존 파일/버전/선택/제출본 참조를 유지한다. 보호 문서·무텍스트·스캔·손상·한도 초과를 명시적으로 처리하고 혼합/다단 문서의 완전성을 보장하지 않는다. 사용자 검토 전 추출문을 AI 입력으로 확정하지 않는다. 초안/확정본/제출본·부모 revision은 바꾸지 않는다.
- 캡처는 OCR 원문→문항 후보→사용자 임시 입력/수정→기존 PUT questions 저장·확인으로 연결한다. 후보는 기본 미확인, 불명확한 제한은 null/UNKNOWN이며 자동 문항 덮어쓰기·자동 확인은 없다. 제공자 미구성이면 새 판독 요청503/행 없음, automaticExtractionAvailable=false. 기존 저장 결과 재조회/동일 명령 재전송은 엔진 가용성보다 먼저 처리한다.
- 공통 content_extraction 작업 테이블을 후보로 검토했다. 기존 file_asset READY와 추출 성공은 별개 수명이다. 원본 버전/캡처 XOR·소유자/같은 지원/정확한 파일 FK, 불변 결과, 요청 키, retryOf, claim/lease fencing이 필요하며 정확한 DDL은 다음 구현 계약에서 확정한다. 기존 PostgreSQL·backend bounded worker1을 재사용하는 안이다. 취소/lease가 파서의 CPU·메모리를 강제 종료한다고 보장하지 않는다. 자원 수치는 벤치마크 전 후보이며 새 실행 환경을 도입하지 않았다.
- Cursor 병렬2담당: `H:/apply-track-extraction-design`/`docs/extraction-design`(문서·버전·로컬 파서 설계), `H:/apply-track-recognition-design`/`docs/recognition-design`(캡처·후보·기존 문항 반영 설계). 루트가 기존 코드·정책 대조, 공식 라이브러리/배포/POM 조사, 작업 API/재시도/미구성 상태·성공 경고·한도 차이를 통합했다. 최종 통합 설계를 우선한다. 두 CLI는 종료됐다.
- 추천 라이브러리는 PDFBox3.0.8 (`org.apache.pdfbox:pdfbox`)과 POI6.0.1 (`org.apache.poi:poi-ooxml`). 2026-12-21 공식 배포·라이선스/최소 Java 요구와 Maven POM200을 확인했다. 둘 다 Apache2.0 로컬 라이브러리이며 API 사용 과금/개인 파일 외부 전송이 필요 없다. 실제 JAR 설치·전이 의존성 충돌·Java25/Spring Boot4.2 호환/파서 정확도·메모리/시간은 미검증이다. 설치 전 이 구체적 도입안을 사용자와 확인한다. Java/Spring/Next/PostgreSQL 버전 변경안은 아니다.
- 검증 범위는 설계와 기존 코드/계약 대조, 공식 문서/POM 열람, Markdown 링크·diff 검사다. 이번에 제품 테스트를 실행하거나 이전250/153/HTTP249건을 추출 기능 통과로 재사용하지 않았다. 컨테이너는 계속 중단돼 있고 볼륨/worktree를 보존했다. main 병합·배포 없음.
- 재개: 사용자에게 위 두 무료 로컬 파서 도입을 확인받은 뒤 API/DDL/한도를 고정하고 ① 지속 작업/API/worker ② PDFBox/POI 어댑터 ③ 상태·미리보기·검토 화면을 병렬 구현한다. OCR 서비스/로컬 Tesseract·외부 전송/비용은 별도 선택 전까지 연결하지 않는다. Google/사람인 실제 연결, AI 맞춤 생성·Gmail, 고급 편집기/자동 제출(B01/B02)은 후속 유지.

### F02 면접·시험 일정과 할 일 직접 관리 완료 (2026-12-21)

- 통합 `feature/manual-schedules-tasks`, base=`feature/manual-application-progress`, [초안 PR #14](https://github.com/dongjun1580/apply-track/pull/14). [일정·할 일 계약](schedules-tasks-contract.md)과 V13에 따라 planning 백엔드·BFF·`/applications/{id}/planning` 화면, 상세 링크와 지원 목록 상단 다가오는 일정5개를 구현했다. 일정은 일시·선택 전형·장소/접속 정보·준비물·메모·예정/완료/취소, 할 일은 제목·확인 링크·메모·미완료/완료를 직접 기록한다. 링크 열기·시간 경과·일정/할 일 완료가 전형/전체/제출 결과를 바꾸지 않는다.
- 조회는 활성 지원 소유자만, 준비 중/지원 완료 모두 가능하다. 일정의 새 변경은 지원 완료에서만, 할 일 변경은 준비 중에도 허용한다. 전체 최종 상태로 차단하지 않는다. 전형은 같은 지원/소유자의 활성 전형에 새로 연결하되 연결된 전형이 나중에 숨겨져도 일정·다가오는 목록에서 유지한다. 같은 숨김 전형 연결 유지/해제 가능. UTC 마이크로초 저장·명시적 한국 시간(고정UTC+09) 입력/표시, 다른 필드만 수정하면 원래 offset·초·마이크로초를 보존한다. 임의 URL을 서버에서 열지 않고 안전한 http/https 링크만 표시한다.
- V13 `application_schedule`/`review_task`는 각각 반복 ID·상태·완료 시각·독립 revision·최초 requestId/지문·숨김 속성을 가진다. 기존 지원/전형·서류는 재사용하며 V1~V12는 수정하지 않았다. 지원 행 잠금 뒤 자식 잠금, 같은 최초 입력 등록 재시도는 현재 편집/숨김 결과를 반환하며 부활시키지 않는다. 동일 내용 PUT/이미 숨김 DELETE는 유효 stale revision에도 무변경. 실제 변경만 해당 자식 revision+1, 완료 시각은 서버 상태 전이 시 기록/다시 열면 제거한다. 부모 지원/준비/전체/전형 stamp와 제출 공고·확정본·파일을 유지한다.
- 화면은 일정/할 일 페이지 URL을 각각 보존하고 전형 선택은 모든 페이지를 조회한다. 오류/충돌은 입력·기준 revision 유지, 최신값 재조회 전 폐기 확인·실패 시 보존. 다른 영역 저장/새로 조회가 미저장 입력을 지우지 않는다. 미해결 등록 키·입력은 같은 지원의 페이지/재조회에서도 유지한다. 조회·저장마다 abort/세대를 검사하고 페이지 이동은 해당 영역만 무효화한다. 전체 재조회가 끝날 때까지 입력/변경을 잠가 늦은 응답 덮어쓰기를 방지했다. 실제 로그인 브라우저 조작은 미검증이다.
- Cursor3담당: `H:/apply-track-planning-api`/`feature/planning-api`(API·도메인/PG/MVC 테스트), `H:/apply-track-planning-ui`/`feature/planning-ui`(Grok 화면/BFF/테스트), `H:/apply-track-planning-docs`/`docs/planning`(문서). UI 담당에 페이지별 요청 취소·세대, 고정 한국 시간/날짜 경계, URL 일치·제품 문구 후속 검토를 맡겼다. 루트는 계약/V13·diff 검토·극단 연도 및 목록 조회 잠금 보완·결합/마이그레이션 검사·실행 검증·최종 기록/Git을 담당했다. 최종 기준은 통합 브랜치다.
- 최종 검증: 백엔드 전체250건(실패/오류/스킵0)·bootJar, 프론트153건(실패/취소/스킵0)·lint·typecheck·프로덕션 build 실제 종료0. 실제 PG에서 준비 중 할 일/미제출 일정 차단·소유권/동일 부모·완료/결과 독립·숨김 전형 유지·재시도/동시성·revision 오버플로·DB 페이지·upcoming의 서버 시각 경계를 검증했다. 제출→전형/일정/할 일→전체 결과→공고 수정→휴지통 자식404→복구 후 같은 일정/할 일/전형·제출 당시 공고·확정본·제출 참조·원본 PDF 바이트 보존도 확인했다.
- 독립 임시 스키마에서 V12 기존 지원 revision7/준비3·전형2개·확정본·제출 참조2개를 유지한 채 V13을 적용했다. 기본값·offset 마이크로초·숨김 전형 참조, 외래 소유자/없는 전형·완료시각 불일치·잘못된 상태/시간대·무한 시각 거부를 검증하고 전체 롤백했다. 기본 DB Flyway V1~V13 success, 관련16개 테이블 모두0이며 실제 사용자 데이터 삭제는 하지 않았다.
- 실제 컨테이너 HTTP: 일정/할 일60+전형32+관리30+목록26+초안/확정35+준비16+문서23+기존27=249조건, health/HTML 통과. 인증 없는 경로·CSRF/Origin·쿼리·1MiB 제한 검사이며 실제 로그인 브라우저 검증을 대신하지 않는다. Google/사람인 실호출·브라우저 저장/이동/복사/링크는 미검증이다. 문항 판독·문서 내용 추출·AI 생성·Gmail은 미연결이다.
- 종료 상태: backend/frontend/db 모두 중단, 볼륨·worktree 보존. 실행 중 검사·Cursor CLI 없음. main 병합·배포는 수행하지 않았다.
- 다음 키 없는 작업은 **업로드한 PDF/DOCX의 내용 추출과 문항 캡처 판독을 위한 설계**다. 파일 보관/정확한 버전 참조와 추출 결과·실패/재시도를 연결한 뒤 외부 키가 필요한 AI 맞춤 생성으로 이어간다. 새 파서/의존성·환경 도입은 기존 규칙에 따라 설치 전에 확인한다. 키 준비 시 실제 Google 로그인·사람인 호출 검증을 병행할 수 있다. Gmail 자동 감지/사용자 승인 반영, 고급 편집기·채용 사이트 자동 제출(B01/B02), 메일·푸시 알림/달력/반복 일정은 후속으로 유지한다. 전체 MVP 완료로 표시하지 않는다.

### F02 전형 단계·결과 직접 기록 완료 (2026-12-21)

- 통합 브랜치 `feature/manual-application-progress`, base=`feature/application-edit-trash`, [초안 PR #13](https://github.com/dongjun1580/apply-track/pull/13). [진행 계약](application-progress-contract.md)에 따라 progress/stages API·BFF와 `/applications/{id}/progress` 화면, 상세 진입 링크를 구현했다. 제출 상태, 개별 전형 결과(미확인/합격/불합격), 전체 상태(진행 중/최종 합격/최종 불합격/지원 철회)는 독립이며 서류 합격을 최종 합격으로 자동 반영하지 않는다. 새 기록은 지원 완료 후에만 허용하고 준비 중에는 조회·제출 안내만 제공한다. 전체 결과를 진행 중으로 명시적으로 되돌릴 수 있다.
- V12는 `job_application` 전체 상태 3개 컬럼과 `application_stage`만 추가한다. 전체/전형 각각의 revision으로 충돌을 검사하고 지원 제출 revision·준비 revision·제출 당시 공고·확정본·제출 파일은 유지한다. 같은 면접 종류를 반복 등록할 수 있고 숨김은 물리 삭제가 아니다. 동일 등록 키/최초 입력 재시도는 수정·숨김 이후 현재 전형을 반환하며 되살리지 않는다. 타인·다른 지원·휴지통은 접근을 차단하고 DB count/page로 활성 전형을 조회한다.
- 화면은 실패/충돌 시 입력·기준 revision을 유지하고 명시적 최신값 조회 때 폐기를 확인한다. 개별 전형 저장이 작성 중인 전체 상태를 지우지 않으며 다른 전형의 미저장 입력도 보존한다. 응답 유실 등 미해결 등록 요청의 키·입력은 같은 지원의 페이지/재조회에서도 유지해 중복 등록을 방지한다. 지원 전환 시 이전 요청을 무효화하고 pending을 해제한다. 실제 로그인 브라우저 조작은 미검증이다.
- Cursor 병렬 담당: `H:/apply-track-progress-api`/`feature/manual-progress-api`(API·PG/웹 테스트), `H:/apply-track-progress-ui`/`feature/manual-progress-ui`(Grok 화면·BFF·테스트), `H:/apply-track-progress-docs`/`docs/manual-progress`(문서 초안). 화면 입력 보존·재시도 키·비동기 응답 반영을 같은 UI 담당에 후속 검토시켰다. 루트는 계약/V12·diff 검토·통합·결합 테스트·실행 검사·최종 기록을 수행했다. 최종 기준은 통합 브랜치이며 원격 중간 저장을 완료했다.
- 최종 검증: 백엔드 전체236건(실패/오류/스킵0)·bootJar, 프론트 전체 테스트·lint·typecheck·프로덕션 build의 실제 종료0 확인. PG에서 개별/전체 결과 독립·revision 분리·동시성·소유권·숨김/재시도·페이지를 검증했다. 실제 제출→전형2개/전체 결과→현재 공고 수정→휴지통→복구 후 전형·제출 공고·확정본·제출 참조·원본 PDF 바이트 보존도 검증했다. 최초 전체 검사236건 중1건은 기존 파일 다운로드 테스트가 비동기 응답 완료 전 본문을 읽어 실패했다. asyncDispatch로 완료를 기다리도록 보완한 뒤 전체 재검사236건이 통과했다.
- 독립 임시 스키마에서 기존 V1~V11 데이터와 지원 revision7/준비3·확정본·제출 참조2개를 구성한 뒤 V12 기본값, 같은 면접2개, 위치 중복·잘못된 상태·소유자 FK 거부를 검증하고 전체 롤백했다. 실제 기본 DB Flyway V1~V12 success, 관련14개 테이블 모두0 확인. 테스트는 자기 fixture만 정리했다.
- 런타임 HTTP: 진행32+관리30+목록26+초안/확정35+준비16+문서23+기존27=189조건 및 health/HTML 통과. 인증 없는 경로/CSRF·Origin/잘못된 쿼리·1MiB 초과 차단 검사이며 실제 로그인 브라우저 검증을 대신하지 않는다. 실제 Google·사람인·클립보드 조작은 미검증, 문항 판독·문서 추출·AI 생성·Gmail은 미연결이다.
- 종료 상태: backend/frontend/db 모두 중단, 볼륨·worktree 보존, 실행 중 검사·Cursor CLI 없음. main 병합·배포는 수행하지 않았다.
- 다음 키 없는 작업은 **전형별 면접·시험 일정과 할 일 직접 관리**다. 지원/전형 소유권·숨김/휴지통·독립 revision 계약을 먼저 정한 뒤 일정·할 일 API와 화면을 병렬로 나눈다. 알림/Gmail 자동 감지와 고급 편집기·채용 사이트 자동 제출(B01/B02)은 후속으로 유지한다. 외부 키 준비 후 Google 로그인·사람인 실제 호출·AI 흐름도 별도로 검증한다. 새 기술·실행 환경은 도입하지 않았다.

### F02 지원 내용 수정·휴지통·복구 완료 (2026-12-21)

- 통합 브랜치 `feature/application-edit-trash`, base=`feature/application-list-filters`, [초안 PR #12](https://github.com/dongjun1580/apply-track/pull/12). [관리 계약](application-management-contract.md)에 PUT 현재 공고/메모 수정, DELETE revision 기반 휴지통, POST 복구, GET 휴지통 요약 목록과 화면/BFF를 구현했다. 준비 중/지원 완료 모두 수정·휴지통·복구 가능하며 제출 상태/제출일 정정과 영구 삭제/자동 비우기는 포함하지 않는다. 기존 V1~V11의 revision/trashed_at을 재사용해 새 스키마·의존성은 없다.
- 실제 변경은 지원 행 잠금/현재 revision에서 원자 처리한다. 같은 정규화 내용의 수정, 이미 휴지통인 삭제, 이미 활성인 복구는 유효한 stale revision에도 변경 없이 반환한다. 실제 변경은 지원 revision/updatedAt만 바꾸고 준비 revision·등록 requestId/원래 fingerprint/createdAt·제출 당시 공고·초안/확정본/파일/제출 참조를 유지한다. 휴지통에서는 정상 상세/자식 API/등록 키 재시도가404이며 복구하면 같은 참조가 다시 보인다. 기본 문서/공통 파일 라이브러리는 별도 자원으로 유지한다.
- 화면: 상세의 수정/확인 후 휴지통 이동, `/applications/{id}/edit`, `/applications/trash` 요약·복구/페이지 URL/정상 목록 링크를 연결했다. 실패/충돌은 입력과 기준 revision을 유지하고 명시적인 최신값 재조회 전 폐기를 확인한다. 동일 지원의 재조회 실패는 입력을 지우지 않는다. 지원/페이지 전환 시 이전 요청을 abort/무효화하고 busy 상태를 초기화해 버튼이 잠기지 않게 했다. 실제 로그인 브라우저 조작은 미검증이다.
- Cursor3담당: `H:/apply-track-management-api`/`feature/application-management-api`(API/JPA/테스트), `H:/apply-track-management-ui`/`feature/application-management-ui`(Grok UI/BFF/테스트), `H:/apply-track-management-docs`/`docs/application-management`(문서 초안). UI 담당에 Java.strip 공백 동등성·offset/연도/마이크로초 비교·pending 범위 변경·PUT 한도 후속 리뷰를 추가 위임했다. 루트는 계약·diff 검토·결합 이력 보존 테스트·통합·실행 검증·타입/테스트 보완과 최종 기록을 담당했다. 모든 CLI는 종료됐고 최종 수정은 통합 브랜치를 기준으로 한다.
- 마감 DATE_TIME은 원래 ISO offset/초/소수 초를 유지하고 같은 UTC 순간/마이크로초로 응답을 비교한다. 문자열 공백은 Java.strip과 동일하게 정규화해 NBSP/BOM 등을 조용히 제거하지 않는다. 지원 PUT 요청/지원 응답은1MiB, 기존 생성 POST 요청은256KiB를 유지한다. 기존 ES2017 설정을 바꾸지 않고 BigInt 생성자와 명시적인 타입 좁히기를 사용했다.
- 최종 검증: 백엔드221건(실패/오류/스킵0)/bootJar, 프론트 전체112건 통과 및 후속 보완 관련11건 재통과, lint/typecheck/프로덕션 build 실제 종료0 확인. 실제 PostgreSQL·보안 필터·테스트 인증 주체로 동일 내용 재시도/충돌/소유권/동시성·등록 키 지문 보존·수정→휴지통→자식404→복구→당시 공고/확정 답변/제출 참조/원본 PDF 바이트 보존을 검증했다. HTTP 관리30+목록26+초안/확정35+준비16+문서23+기존27=157조건과 health/HTML 통과. 실제 Google/사람인/브라우저 검증의 대체가 아니다.
- 검증 중 정정: 최초 backend221건 중3 HTTP 실패는 DELETE 테스트의 CSRF form 매개변수가 revision 전용 쿼리에 섞인 원인이어서 실제 UI와 같은 header로 맞췄다. 프론트 lint의 Buffer import/정규식과 타입 검사의 ES2017 BigInt literal/unknown 필드 오류를 보완했다. 타입 검사 종료 전 통과로 잘못 안내·체크포인트 기록한 것은 즉시 정정했고 이후 실제 종료코드0을 확인했다.
- 기본 DB 관련13개 테이블 모두0, Flyway V1~V11 success. 각 테스트가 자기 fixture만 정리했으며 실제 사용자 데이터 삭제는 하지 않았다. backend/frontend/db 모두 중단, 볼륨/worktree 보존, 실행 중 검사/CLI 없음. main 병합·배포는 하지 않았다. 실제 로그인 브라우저의 편집/취소/이동/복구·Google/사람인 실호출·클립보드는 미검증이며 문항 판독/문서 추출/AI 생성은 미연결이다.
- 다음 키 없는 작업은 지원별 전형 단계와 결과의 직접 기록이다. 제출 상태와 전형/결과를 구분한 기존 설계와 비교해 계약·스키마를 먼저 정하고, 전형/결과 API와 화면은 병렬 분담한다. 키 준비 시 실제 Google 로그인/사람인·추출/판독/맞춤 생성 검증도 진행한다. Gmail 자동 확인과 고급 편집기·자동 제출(B01/B02)은 후속으로 유지한다.

### F01/F02 지원 목록 마감 정렬·필터 완료 (2026-12-21)

- 통합 브랜치 `feature/application-list-filters`, base=`feature/letter-confirmation`, [초안 PR #11](https://github.com/dongjun1580/apply-track/pull/11). [목록 계약](application-list-contract.md)에 기존 ‘준비 중 마감 가까운 순/지원 완료 별도 조회’를 구현했다. 화면 기본값은 PREPARING/DEADLINE/ALL/page0, API 생략 기본값은 기존 호환을 위해 ALL/NEWEST/ALL이다. 전체·준비 중·지원 완료, 오늘/내일~D-3/마감됨/상시/미확인 필터, 최근 등록/마감 순을 제공한다. URL에 필터·정렬·페이지를 보존하고 조건 변경 시 page0으로 돌아간다.
- 서버 Clock 시각을 요청마다 한 번 캡처해 Asia/Seoul로 판정한다. DATE는 해당 날짜 전체 유효/다음 날부터 마감됨, DATE_TIME은 해당 instant에 마감됨이다. DEADLINE은 유효 마감→상시→미확인→이미 마감 순이고, 동률은 생성 시각 DESC/id ASC로 고정한다. 소유자/휴지통·상태/마감 필터와 정렬·페이지·개수는 DB에서 처리한다. 목록은 요약 컬럼만 JDBC projection하며 생성·상세·제출 확인의 JPA는 유지한다. V1~V11을 그대로 사용하며 새 스키마/의존성은 없다.
- 오늘 마감은 빨강·굵게, D-1~D-3은 주황과 문구, 지난 날짜/시각은 마감됨으로 표시한다. 목록·상세가 같은 표시 함수를 사용하며 날짜만 있는 공고에 임의 시각을 넣지 않는다.60초/focus·visible 복귀 시 목록을 갱신하고 이전 조건의 응답은 abort/세대로 무시한다. 잘못된 URL은 안내/초기화, 조회 실패는 오류/재시도로 구분한다. 지원 상태·공고/초안/제출본을 변경하지 않는다.
- Cursor3담당: `H:/apply-track-list-api`/`feature/list-filter-api`(API/DB/테스트), `H:/apply-track-list-ui`/`feature/list-filter-ui`(Grok 화면/BFF/테스트), `H:/apply-track-list-docs`/`docs/list-filters`(문서 초안). UI 담당에 긴 선행0 정수 쿼리 호환과 URL/새로고침 흐름 후속 리뷰를 맡겼다. 루트는 계약·diff 검토·빈 테스트 클래스 제거·통합·HTTP 검사·최종 기록과 Git을 담당했다. 모든 Cursor CLI는 종료됐다. 최종 수정은 통합 브랜치를 기준으로 한다.
- 검증: 백엔드197건(실패/오류/스킵0)/bootJar, 프론트96건/lint/typecheck/프로덕션 build 통과. 실제 PostgreSQL에서 시간 동일 경계·offset 일치·KST 자정·모든 마감 종류·소유자/휴지통·상태 AND 필터·전역 페이지/개수·동률·요약 본문 제외를 검증했다. HTTP 목록26+초안/확정35+준비16+문서23+기존27=127조건과 health/HTML 통과. 초기 lint의 테스트 URLSearchParams import 누락은 node:url import로 보완했다.
- 테스트는 자체 fixture만 정리했으며 기본 DB 관련13개 테이블 모두0, Flyway V1~V11 success다. backend/frontend/db 모두 중단하고 볼륨/worktree를 보존했다. 실행 중 검사/CLI 없음. main 병합·배포는 하지 않았다. 실제 Google·사람인·로그인 브라우저의 필터 이동/자동 갱신/클립보드 조작은 미검증이며 문항 판독·문서 추출·AI 생성도 미연결이다.
- 다음 키 없는 작업 후보는 지원 내용 일반 수정·휴지통/복구 계약과 구현이다. 당시 초안/확정본/실제 제출 스냅샷 보존을 먼저 연결해야 한다. 키 준비 시 Google 실제 로그인 브라우저 흐름과 사람인 실호출, 추출·판독·맞춤 생성 어댑터를 별도로 진행한다. Gmail, 고급 편집기·자동 제출(B01/B02)은 후속으로 유지한다.

### F07/F08 자기소개서 확정·복사·실제 제출본 연결 완료 (2026-12-21)

- 통합 브랜치 `feature/letter-confirmation`, base=`feature/preparation-sources`, [초안 PR #10](https://github.com/dongjun1580/apply-track/pull/10). [확정·복사·제출본 계약](letter-confirmation-contract.md)과 V11을 추가했다. 답변 전체 저장과 CONFIRMED/확정 시각/revision 증가를 원자 처리하며, 확정본은 직접 변경하지 않는다. 수정은 당시 공고/문항/입력/답변을 모두 복사한 새 DRAFT(fork, parentLetterId)로 이어진다. 확정·복사·제출본 연결은 지원 상태/준비 revision을 바꾸지 않는다.
- 확정 전 답변 검토와 실제 사이트 제한 확인을 각각 받는다. 앱 문자 수는 Unicode code point, 공백 제외는 계약의 White_Space 집합이다. 알려진 CHARACTERS/공백 기준에서 초과하면 확정을 거부하고, 중간 저장은 허용한다. 사이트 바이트 인코딩은 미확정이므로 UTF-8은 참고값만 표시하며 BYTES/UNKNOWN을 자동 통과로 표시하지 않는다. 해당 사이트의 실제 계산 기준은 사용자가 확인해야 한다.
- 확정된 저장 답변만 문항별/전체 클립보드 복사하고, 클립보드 실패 시 읽기 전용 텍스트를 제공한다. 실제 브라우저 클립보드 동작은 미검증이다. 지원 완료 기록 뒤 실제 사용한 확정본을 별도로 선택/확인해 보관한다. 기존 submitted_document를 확장해 파일 버전/직접 파일/같은 지원의 확정 자기소개서 중 정확히 하나를 받으며, 역할별1개·교체 금지·재시도·소유권을 유지한다. 파일형 응답은 letterVersionId=null, 확정본형은 파일 관련 필드=null이다.
- Cursor3담당: `H:/apply-track-confirm-api`/`feature/confirm-letter-api`(letters API/테스트), `H:/apply-track-submit-letter`/`feature/submitted-letter-api`(제출 출처/테스트), `H:/apply-track-confirm-ui`/`feature/confirm-letter-ui`(Grok 화면/BFF/테스트). 이후 같은 UI 담당에 생성/fork 재시도 리뷰를 추가 위임하고 `H:/apply-track-confirm-docs`/`docs/letter-confirmation`에6개 문서 초안을 맡겼다. 루트는 공통 계약/DDL·결합 테스트·diff 검토·통합·실행 검증과 최종 기록을 담당했다. 결과는 통합 브랜치를 기준으로 하며 모든 CLI는 종료됐다.
- 리뷰 보완: 일반 생성/fork의 응답 유실 뒤 다른 탭에서 해당 초안을 확정해도 같은 요청의 현재 결과로 열 수 있다. 부모/지원/ID를 엄격히 확인하고 불확실한 응답에서 요청 키를 바꾸지 않는다. 확정은 현재 작성 답변을 보내며 실패 시 입력 유지, 같은 확정 답변 재전송은 SUBMITTED/stale revision에도 무해하게 처리한다.
- 최종 검증: 백엔드179건(실패/오류/스킵0)/bootJar, 프론트82건/lint/typecheck/프로덕션 build 통과. 실제 PostgreSQL·보안 필터·테스트 인증 주체를 통한 확정 실패 롤백/정규화/제한/소유권/CSRF/동시성·확정→fork→지원 완료→확정본 연결/재조회/재시도·기존 파일 흐름을 검증했다. HTTP 신규/초안35+준비16+문서23+기존27=101조건과 health/HTML 검사 통과. 프론트 라우트 가이드는 설치된 Next.js 문서에서 확인했다.
- 독립 스키마에서 V10 기존 초안/파일 제출 참조에 V11을 적용해 보존을 확인했다. 확정 시각·배타 출처·이력서에 자기소개서 연결 금지 CHECK를 확인하고 임시 스키마 전체를 롤백했다. 기본 DB Flyway V1~V11 success, 관련13개 테이블 모두0. 테스트는 자기 fixture를 정리했으며 임의 사용자 데이터 삭제는 하지 않았다. backend/frontend/db 모두 중단, 볼륨/worktree 보존, 실행 중 명령 없음. main 병합·배포는 하지 않았다.
- 실제 Google·사람인·로그인 브라우저 조작/클립보드·사이트별 글자/바이트 계산·문항 판독·문서 추출·AI 생성은 미검증/미연결이다. 다음은 공급자/키가 준비되면 문서 추출·문항 판독·맞춤 생성 어댑터를 연결하고, Google 준비 시 실제 로그인부터 확정/복사/제출본까지 브라우저 검증한다. 키 없이 진행할 독립 작업 후보는 지원 목록 마감 정렬/필터, 일반 수정·휴지통 계약/구현이다. Gmail 자동 확인은 별도 후속, 고급 편집기·자동 제출(B01/B02)도 계속 후속으로 남긴다.

### F07 기본 문서 버전 선택·직접 작성 초안 구현 결과 (2026-12-21)

- 통합 브랜치 `feature/preparation-sources`, base=`feature/preparation-questions`, [초안 PR #9](https://github.com/dongjun1580/apply-track/pull/9). [문서 선택·초안 계약](letter-draft-contract.md), V9/V10, 선택 API와 직접 작성 DRAFT 생성/목록/상세/답변 중간 저장 및 화면/BFF를 구현했다. main 병합·배포는 하지 않았다. AI 자동 생성·문서 내용 추출·최종 확정/복사·제출본의 자기소개서 연결은 아직 없다.
- 이력서/자기소개서는 역할별 특정 버전을 직접 선택하며 최신 버전으로 자동 교체하지 않는다. 숨긴 기존 선택을 유지하거나 해제할 수 있지만 새로 숨긴 버전을 선택할 수는 없다. 선택 저장은 준비 revision만 갱신한다. 초안은 당시 공고·확인 문항/제한·선택 버전/문서명을 고정하고 빈 답변으로 시작한다. 답변 중간 저장은 초안 revision만 갱신하며 지원/준비 revision과 고정 입력을 바꾸지 않는다. 소유권·CSRF·동시 수정·동일 요청 재시도·SUBMITTED 변경 차단을 적용했다. 선택 JSON은1MiB, 초안 JSON은8MiB다.
- Cursor 병렬3담당: `H:/apply-track-source-selection`/`feature/source-selection-api`(선택 API), `H:/apply-track-letter-drafts`/`feature/manual-letter-api`(고정 입력·답변 초안), `H:/apply-track-letter-ui`/`feature/manual-letter-ui`(Grok 화면/BFF). 중단 후 Cursor에 `H:/apply-track-source-resume-fix`(테스트 기대값 수정), `H:/apply-track-letter-ui-review`(입력 유실·재시도 검토), `H:/apply-track-source-letter-docs`(문서 초안)를 추가 배정했다. 루트가 계약/DDL·결합 HTTP 테스트·diff 검토/통합·실행 검증을 맡았다. 최종 수정은 통합 브랜치를 기준으로 한다. CLI는 모두 종료됐다.
- 사용자 요청에 따라 큰 구현·분석·초안 리뷰·문서 초안은 Cursor에 우선 위임하고 루트는 검토·통합·검증에 집중하는 규칙을 AGENTS.md에 기록했다. 개인 키트/비밀 설정은 CLI에 전달하지 않는다. Cursor 이용 가능 예상 기간은2027-01-08~09이며 사용량 절감률은 측정하지 않았다.
- 검토 중 보완: 생성 응답 유실 시 같은 요청 ID/준비 revision을 유지하고 준비 상태가 바뀌어도 같은 명령으로 재시도한다. 확정 실패 응답에서만 새 시도를 허용한다. 명시적 재조회가 실패해도 작성 답변/문서 선택을 유지한다. 지원·초안 전환 시 이전 상태를 비우고 늦은 조회를 무시한다. 숨긴 선택을 유지하며 다른 역할을 해제하는 허용 동작에 맞게 테스트를 수정했다.
- 최종 검증: 백엔드160건(실패/오류/스킵0)/bootJar, 프론트75건/lint/typecheck/프로덕션 build 통과. 실제 PostgreSQL·비공개 임시 파일·보안 필터를 거친 통합 테스트로 업로드→버전 선택→확인 문항→초안 생성→원본 교체/숨김/공고·문항 변경→과거 입력 보존→답변 저장/재시도→지원 완료 후 변경 차단을 확인했다. 테스트 인증 주체를 사용했으며 실제 Google 로그인/브라우저 검증은 아니다.
- V8 합성 기존 데이터에 V9/V10을 적용해 지원 revision/문항/문서 버전 보존과 새 FK 연결을 확인하고 전체 임시 스키마 트랜잭션을 롤백했다. 기본 DB Flyway V1~V10 success, 사용자/계정연결/지원/파일/문서/제출본/문항/선택/초안 관련13개 테이블은 모두0이다. HTTP는 신규24+준비16+문서23+기존27=90조건 및 health/HTML 검사 통과. frontend 재시작 직후 준비 전 연결 종료가 있어 healthy 확인 후 전부 재실행해 통과했다.
- 실제 Google·사람인·브라우저 조작·자동 판독·문서 내용 추출·AI 생성은 미검증/미연결이다. 다음은 초안 최종 확인·확정/복사와 실제 제출본 연결의 계약을 먼저 정하고, 공급자와 키 준비 시 문서 추출·문항 판독·맞춤 생성 어댑터를 연결한다. 고급 편집기·채용 사이트 자동 제출(B01/B02)은 후속으로 유지한다. 종료 시 컨테이너는 중단하고 볼륨/worktree를 보존한다.

### F07 문항 캡처·직접 입력/확인 구현 결과 (2026-12-21)

- 통합 브랜치 `feature/preparation-questions`, base=`feature/document-library`, [초안 PR #8](https://github.com/dongjun1580/apply-track/pull/8). 마지막 코드 수정은 `dc98642`이며 이후 이번 인수인계 기록 커밋이 이어진다. main 병합·배포는 하지 않았다. 사용자 확정: PNG·JPG/JPEG, 이미지당 최대10MB(10MiB). 기본 이력서·자기소개서는 기존 PDF/DOCX 정책을 유지한다.
- [문항 준비 계약](preparation-contract.md)과 V7/V8을 구현했다. `question_capture`/`question`은 기존 지원·파일을 참조하며 독립 preparation_revision과 지원 행 잠금으로 원자 저장한다. 지원 제출 JPA revision·상태·당시 공고·updatedAt은 준비 편집으로 바꾸지 않는다. 문항 고정 UUID/순서·제한 값/단위·공백 기준·개별 확인을 보존하고, 빠진 문항/캡처는 숨긴다. 같은 문항 PUT/캡처 요청 재시도는 중복 변경 없이 반환하며 이후 편집이 있으면409로 막는다. SUBMITTED는 읽기와 무해한 재시도만 허용한다.
- 지원 상세의 준비 링크→캡처 보관→문항 직접 입력/순서/확인·중간 저장을 연결했다. 문항 수정 시 확인 체크를 해제하며 실패 시 입력을 유지하고 충돌 재조회는 사용자가 확인한 뒤 수행한다. 작성 중인 문항이 있으면 캡처 변경을 막아 조용한 덮어쓰기를 피한다. 준비 JSON은30문항·각5000자의 한글을 수용하도록1MiB로 제한한다. 자동 판독/AI 연결은 아직 없으며 이를 화면에 명시한다.
- 파일 업로드는 PNG/JPEG 실제 헤더·종료 표식·디코딩 전 가로/세로30000픽셀·총40000000화소 제한·실제 ImageIO 픽셀 디코딩을 검사한다. 원본 바이트는 유지한다. 이미지 캡처를 기본 이력서/자기소개서로 등록하는 요청은 거부한다. 다운로드는 인증된 attachment/no-store/nosniff이며 공개 이미지 URL은 만들지 않는다. 사용자 선택 파일의 미리보기는 임시 object URL을 해제한다.
- 병렬3담당: `H:/apply-track-preparation-api`/`feature/preparation-api`(Cursor 준비 API/저장), `H:/apply-track-preparation-ui`/`feature/preparation-ui`(Grok 화면/BFF), `H:/apply-track-capture-files`/`feature/capture-files`(Cursor 이미지 파일 검증). 루트는 공통 계약/DDL/결합 HTTP 검증과 검토·통합·수정·실행/commit/push를 수행했다. 원본 브랜치는 중간 스냅샷이며 최종 수정은 통합 브랜치에 있다. CLI 프로세스는 모두 종료됐다.
- 최종 검증: 백엔드129건(실패·오류·스킵0)/bootJar 성공, 프론트55건/lint/typecheck/프로덕션build 성공. 실제 PostgreSQL·전용 임시 파일·보안 필터에서 PNG 업로드→캡처 연결→문항 저장→숨김→원본 바이트 다운로드, 종류/소유권/CSRF/상태·revision·동시성·잘린/과대 이미지 거부를 확인했다. 독립 임시 스키마의 V6 기존 지원/파일 메타데이터가 V7/V8 후 유지됨을 확인하고 트랜잭션 전체를 롤백했다. 기본 DB V1~V8은 모두 success다.
- 런타임 준비16+기존 문서23+기존 지원/추출27조건(총66)과 health/HTML 검사 통과. 검증 중 두 문제를 실제 수정했다: PNG 디코더가 누락된 종료 부분을 허용해 PNG IEND/JPEG EOI 확인을 추가했고, 실행 중인 공유 JAR을 bootJar가 다시 써 Boot loader ZIP 오류가 나던 개발 기동을 컨테이너 `/tmp` 복사본 실행으로 변경했다. 서버 실행 중 bootJar 재생성 이후에도 health/API 정상 응답을 확인했다. 잘못된 캡처 revision은 BFF400으로 정합성을 맞췄으며 Docker/Windows 개발 캐시 반영을 위해 프론트를 재기동한 뒤 최종 런타임을 재검사했다.
- 실제 Google 로그인·사람인 호출·브라우저 조작·자동 판독·AI 생성은 미검증/미연결이다. 합성 fixture는 각 테스트가 정리했고 기본 DB 사용자/지원/파일/문서/버전/제출 참조/캡처/문항은 모두0이다. 종료 시 backend/frontend/db는 모두 중지하고 볼륨/worktree를 유지했다. 실행 중 명령은 없다.
- 다음은 준비에 사용할 기본 문서 버전 선택(PREPARATION_SOURCE)과 이후 생성 입력 고정/초안 검토 흐름을 연결하는 단계다. 기본 문서 선택 저장/API와 초안 검토 화면 기반을 독립 계약에 맞춰 병렬 분담할 수 있다. 실제 문항 판독·문서 내용 추출·맞춤 생성은 공급자/키와 검증 가능한 입력 계약을 정한 뒤 연결한다. Google 설정이 준비되면 실제 로그인/캡처/문항/문서/제출본 브라우저 검증을 별도로 수행한다. B01/B02 고급 편집기·자동 제출은 후속으로 유지한다.

### F07/F08 파일·문서 버전·제출본 보관 구현 결과 (2026-12-20)

- 사용자가 기본 이력서·자기소개서 파일을 PDF·DOCX, 파일당 최대10MB로 확정했다. 구현 상한은10MiB(10,485,760바이트), 비공개 로컬 볼륨이다. 목록 제거는 숨김이며 이전 제출본은 유지한다. 직접 올린 실제 제출 파일은 기본 문서 목록에 자동 추가하지 않는다.
- 통합 브랜치는 `feature/document-library`, base는 `feature/submission-confirmation`이다. [초안 PR #7](https://github.com/dongjun1580/apply-track/pull/7)에 저장했다. 마지막 구현 커밋은 `167c5ee`이며 이후 이번 인수인계 기록 커밋이 이어진다. main 병합·배포는 하지 않았다.
- 구현: 소유자 전용 업로드/다운로드와 READY 조회 포트, 기본 문서 등록/목록/불변 새 버전/이력/숨김, SUBMITTED 지원의 특정 버전 또는 최종 파일 보관. 제출 종류별1개를 고정하며 교체/정정 API는 없다. 제출 파일 보관이 지원 상태·revision·당시 공고를 바꾸지 않는다. [파일·문서 계약](document-contract.md), 실제 스키마 V5/V6, [데이터 모델10절](data-model.md#10-파일문서-버전실제-제출-참조-f07f08)을 연결했다.
- `/documents`와 지원 상세에 화면을 연결했다. 실제 제출 파일 확인 체크는 선택 변경 시 초기화한다. 업로드와 메타데이터 저장을 나누고 성공한 fileId와 같은 재시도 키를 유지한다. JSON과 바이너리 BFF는 경로/Origin/CSRF/수신 크기를 제한한다. 파일을 base64로 보내지 않으며 다운로드 헤더·실제 길이를 검사한다. Google 설정/세션 확인 중·실패·로그아웃·로그인 상태를 구별하고 로그인 전 저장을 막는다.
- Cursor 병렬3담당: `H:/apply-track-file-assets`/`feature/file-assets`(파일 저장), `H:/apply-track-document-versions`/`feature/document-versions`(문서/버전/제출 참조), `H:/apply-track-document-ui`/`feature/document-ui`(Grok 화면/BFF). 통합 담당이 계약/DDL/결합 HTTP 검증, 검토·수정·cherry-pick·실행 검증·commit/push를 수행했다. 각 원본 브랜치는 중간 스냅샷이므로 후속 개발은 통합 브랜치 최신 결과를 기준으로 한다. CLI 프로세스3개는 종료됐고 각 담당 체크포인트도 원격 저장했다.
- 검토 중 수정: 중복 서비스 bean, 보안 wrapper의 multipart 접근, 재시도의 현재 revision/휴지통 검사, Node TypeScript 모듈 경로/응답 타입, 다운로드 길이/attachment 검증, 동시 최초 디렉터리 생성 경합을 보완했다. DB 커밋 응답 유실 시 READY 파일을 지우지 않고 상태 재조회하며, DB 상태도 확인할 수 없으면 파일을 보존한다. PDF 헤더/DOCX ZIP 구조 검사는 내용 분석·악성코드 검사 성공을 뜻하지 않는다.
- 검증: 최종 백엔드108건(실패·오류·스킵0)/bootJar 성공, 프론트38건/lint/typecheck/프로덕션build 성공. 실제 PG+전용 임시 파일+보안 필터에서 업로드→기본 등록→지원 완료→버전 보관→교체/숨김→원래 바이트 다운로드, 소유권/CSRF/재시도/동시성/실패 보상을 확인했다. V1~V6 success 및 V4 기존 합성 지원의 값·PREPARING·revision0 보존을 확인했다.
- 런타임: 3서비스healthy 확인 후 `scripts/check-document-http.py`23조건, 기존 제출/저장/추출 HTTP27조건, 기반 health/HTML 검사 통과. 실제 Google 로그인·사람인 호출·브라우저 조작은 미검증이다. 테스트/마이그레이션 합성fixture만 정리했고 기본 DB의 사용자/외부식별자/지원/파일/문서/버전/제출 참조는 모두0이다. 종료 시 backend/frontend/db 모두 중지하고 볼륨/worktree를 유지했다. 실행 중 명령은 없다.
- 다음 작업은 F07/F08 문항 캡처 등록과 문항 확인·편집 화면, 이후 기본 문서 내용 추출/맞춤 자기소개서 생성·사용자 검토 연결이다. 캡처 이미지 형식/크기와 문항 확인 계약을 좁힌 뒤 파일/문항 저장과 화면을 병렬 분담할 수 있다. AI 공급자/API 키가 없어도 캡처 보관과 직접 문항 입력은 독립 개발 가능하다. Google 설정이 준비되면 실제 로그인/파일/지원/제출본/로그아웃 브라우저 검증도 별도로 수행한다. Gmail·자동 삭제/백업·제출 파일 정정, 고급 편집기/자동 제출(B01/B02)은 후속으로 유지한다.

### 이전 제출 확인 단계 종료 메모 (참고)

- 방금 완료한 작업: 실제 제출 확인 API와 상세 화면을 연결했다. 제출일과 실제 제출 체크 후 지원 완료로 기록하고, 당시 공고를 고정한다. 같은 날짜 중복 확인·다른 날짜 충돌·동시 요청·소유권/CSRF를 검증했다. 실제 제출 서류 파일 보관은 아직 구현하지 않았다.
- 최종 검증: 백엔드72건·프론트18건·실제 HTTP27조건 통과, bootJar와 프론트 lint/typecheck/build 성공. 실제 Google 로그인·사람인 호출·브라우저 조작은 미검증이다.
- 저장/종료 상태: `feature/submission-confirmation`, 원격 저장된 기존 마지막 커밋 `40ec9d6`, 초안 PR #6은 OPEN/DRAFT이며 base는 `chore/google-login-readiness`다. backend/frontend/db 모두 exited이고 실행 중 테스트 명령은 없다. main 병합·배포는 하지 않았다.
- 이어서 할 일: F07/F08 기본 이력서·자기소개서 파일 등록/재사용과 지원별 실제 제출본 보관. 파일 형식·크기·보관 정책을 먼저 정한 뒤 저장/API와 화면을 병렬 분담한다. Google 설정이 준비되면 실제 로그인 검증도 병행한다. Cursor/Grok 활용과 중간 저장 지침은 유지한다.

- 최신 작업 브랜치는 `feature/submission-confirmation`, base는 `chore/google-login-readiness`다. [초안 PR #6](https://github.com/dongjun1580/apply-track/pull/6)에 실제 제출 확인 API/화면·당시 공고 보존을 저장했다. main 병합·배포는 하지 않았다.
- F02 구현: 상세에서 제출일(Asia/Seoul 오늘 이하)과 실제 제출 체크를 확인한 뒤 POST `/api/applications/{id}/submission`으로 지원 완료를 기록한다. 실제 채용 사이트 전송이나 서류 파일 보관은 수행하지 않는다. 서버 성공 응답 검증 전에는 화면 상태를 바꾸지 않는다. 실패하면 날짜/체크를 유지하고409는 명시적 최신 정보 재조회로 처리한다.
- 최초 제출은 현재 revision과 같아야 하고 상태·지원일·`submitted_*`5개 컬럼을 한 트랜잭션으로 기록한다. `@Version Long revision`이 신규0/첫 확인1을 관리한다. 같은 날짜 재시도는 오래된 revision이어도 변경 없이 현재 결과를 반환하고, 다른 날짜409/오래된 준비 중 revision409/잘못된 입력400을 구별한다. 미래 제출일은 거부한다. 실패한 잠금 트랜잭션 밖 재조회로 같은/다른 날짜 경합을 처리한다.
- V4는 기존 `job_application`에 당시 공고 컬럼과 일관성 CHECK만 추가했다. 새 테이블은 없고 기존 snapshot 없는 SUBMITTED 행은 현재 값으로 채우지 않는다. 목록은 `submittedOn`만 추가하고 당시 본문은 상세 `submittedPosting`으로만 보낸다. 실제 제출 파일 연결·제출일 정정·일반 수정/휴지통 API는 후속이다.
- 병렬 실행: `H:/apply-track-submission-api`/`feature/submission-api`의 Cursor 기본 모델과 `H:/apply-track-submission-ui`/`feature/submission-ui`의 Grok4.7이 각 코드를 작성했다. 루트가 계약/V4/HTTP 검증을 맡고 코드 검토·commit/push·cherry-pick·실행 검증을 수행했다. 불필요한 폼 re-export를 제거하고 입력 오류 응답 코드/클라이언트 성공 확인/큰 응답 회귀 검사를 보완했다. 원시 CLI 결과는 무시된 `.local`에만 있다.
- 검증 완료: 백엔드72건/실패·오류0 및 bootJar 성공. PG 제출 확인10건에 같은/다른 날짜 동시 요청·고정 공고·legacy·revision·미래 날짜를 포함하고, 웹 필터/컨트롤러에서는 인증·CSRF·타인/휴지통404·중복/충돌·잘못된 JSON을 검사했다. 프론트18건과 lint/typecheck/프로덕션build 성공. 최초 테스트1건의 Docker BACKEND_URL 기대값 차이는 테스트 환경을 격리해 보완했다.
- 최신 서비스3개healthy 후 실제 HTTP27조건과 기존 health/HTML 검사를 통과했다. runtime 검사는 미인증/CSRF/경로 제한을 포함하며 로그인한 전환은 테스트 principal+실제 DB로 검증했다. 실제 Google 로그인·브라우저 조작·사람인 실호출은 미검증이다. V1~V4 모두 success이고 기본 DB의 테스트 행은 모두 정리됐다. 검증 후3컨테이너를 중지하고 볼륨/worktree를 유지한다.
- 다음 독립 구현 후보는 기본 이력서/자기소개서 파일 등록·재사용과 지원별 실제 제출 서류 보관(F07/F08)이다. 파일 형식·크기·보관 정책을 먼저 좁힌 뒤 저장/검증·API·화면을 병렬 분담한다. Google ID/Secret은 여전히 없어 [로컬 연결 가이드](google-login-local.md)에 따른 사용자 설정이 준비되면 실제 로그인/저장/제출 확인/로그아웃 검증도 병행한다. 제안인 고급 편집기·자동 제출은 B01/B02로 유지한다.

### 이전 완료 단계 (참고)

- 최신 후속 브랜치는 `chore/google-login-readiness`, base는 `feature/application-storage`다. [초안 PR #5](https://github.com/dongjun1580/apply-track/pull/5)에 OAuth 로컬 설정 가이드·준비 검사와 로그인 UX 보완을 저장했다. main 병합·배포는 하지 않았다.
- 실제 연결의 차단 요인: 로컬 `.env`에는 Google Client ID/Secret이 없다. 사용자에게 웹 클라이언트 발급 여부를 질문했으며 아직 답변/설정을 받지 않았다. Google Cloud 로그인 계정 접근이나 실제 OAuth client 생성은 하지 않았다. 사용자가 [로컬 연결 가이드](google-login-local.md)에 따라 본인 계정에서 발급한 값을 `.env`로 공급해야 한다. 비밀값은 채팅/공개 저장소로 받지 않는다.
- `scripts/check-google-login.ps1` 추가: 프론트의 설정 상태, 백엔드의 Google authorization redirect, 예상 callback·code flow·openid/email/profile·state 존재를 검사한다. 비밀값/state/전체 인증 주소를 출력하거나 redirect를 따라가지 않는다. 미설정 exit2, 가상 client 설정의 임시 서버 정상 redirect exit0·잘못된 callback exit1을 확인했다. 실제 Google 로그인 성공을 뜻하지 않는다. 임시 서버는 종료·제거했다.
- UX 보완: 로그인 확인 중/확인 실패/로그아웃을 구별하고 확인 재시도·미인증 저장 차단·로그인 이동 전 입력 소실 확인·브라우저 전체 이탈 경고·저장 진행 live 안내·직접 입력 포커스·모바일 줄바꿈을 추가했다. 기본 데이터는 메모리에만 둔다. 로그인 이동 후 자동 복원은 없고 내부 SPA 이동 전체를 차단하는 라우터 가드도 아니다. 마지막 추출 출처/경고는 기존 입력과 함께 유지해 새 주소와 혼동하지 않게 했다.
- 이번 검증: 프론트12건/오류0·lint/typecheck/build 성공, PowerShell 문법·위 preflight3분기와 기존 readiness/HTML 검사 통과. 백엔드 코드는 변경하지 않아 기존58건을 다시 실행하지 않았다. 실제 브라우저 조작/Google consent/callback은 여전히 미검증이다. 검증 후 기본3컨테이너는 중지하고 볼륨을 유지한다.
- 다음은 사용자의 OAuth 로컬 설정→Compose 재기동→준비 검사→실제 브라우저 로그인/저장/재조회/로그아웃이다. 외부 설정이 없는 상태에서 이를 완료했다고 표시하지 않는다. 별도 문서/제출 확인 API 작업을 시작하려면 기존 계약에 맞춰 병렬 분담할 수 있다.

- 프론트 UX 작업 선호: 사용자는 화면 흐름·문구·배치·접근성 개선에 Cursor의 Grok 활용을 허용했다. `H:/apply-track-ux-review`에서 `grok-4.7-high`의 읽기 UX 검토를 실제 수행했고 통합 담당이 호환되는 항목을 선택해 위 보완을 구현·검증했다. Grok이 파일을 수정하거나 브라우저로 검증한 것은 아니다. 원시 검토 결과는 무시된 `.local`에만 보관했다. Cursor 사용 가능 예상 기간은 2027-01-08~09경까지이며 이후 이용 가능 여부는 다시 확인한다.

- 현재 브랜치 `feature/application-storage`. Google 검증 결과→내부 UUID 연결, 준비 중 저장·요청 재시도, 소유자별 목록/상세, 입력/메모·화면을 구현했다. 계정/지원 V1~V3 Flyway가 적용되며 Hibernate는 validate다. 수정·실제 제출 확인·휴지통 API, 문서·Gmail은 후속이다.
- 목록 과다 응답 보완 완료: `ApplicationStore.Results`는 `List<ApplicationSummary>`를 반환한다. 요약은 id/회사/모집명/마감/상태/revision/시각만 포함하고 sourceUrl/업무/요건/메모는 상세·저장 응답에만 있다. 프론트도 요약과 상세를 구별한다. 목록 JPA 쿼리의 전체 엔티티 읽기는 남아 있어 projection 최적화는 후속이다.
- 병렬 실행: 별도 worktree `H:/apply-track-list-summary`/`feature/list-summary-api`에서 Cursor CLI가 백엔드를 수정했고 통합 담당이 프론트·HTTP 검증을 병행했다. Cursor 결과를 검토한 뒤 `caf73ae`를 통합 브랜치에 cherry-pick했다. 테스트는 통합 담당이 실행했다. Codex 담당 추가 실행 없이 진행했고 실제 토큰 절감률은 측정하지 않았다. 원시 CLI 로그·실행 스크립트는 무시된 `.local`에만 있다. 비밀 설정/개인 참고 키트는 작업 입력으로 제공하지 않았다.
- 검증: 백엔드 전체58건/실패·오류0, bootJar 성공. 긴 한국어 업무/요건 각19,990자·메모9,990자 등을 가진 공고20건의 직렬화 목록이256KiB미만이며 모든 상세 원문이 유지됨을 실제 PostgreSQL에서 확인했다. 웹 보안/컨트롤러 테스트에서도 목록 본문 제외와 상세 본문 보존을 확인했다.
- 프론트10건과 lint/typecheck/프로덕션build 성공. 최신 코드로 backend 재시작 후 Compose3서비스healthy, 런타임 HTTP20조건과 기존 준비 상태 검사를 통과했다. 런타임 검사는 페이지/프록시/미인증/CSRF/입력 제한을 포함한다. 로그인한 저장·재조회·타인404는 테스트의 신뢰된 principal과 실제 DB로 검증했으며 실제 Google 브라우저 로그인으로 검증한 것은 아니다. 브라우저 조작·실제 사람인 호출도 미검증이다.
- [초안 PR #4](https://github.com/dongjun1580/apply-track/pull/4), head=`feature/application-storage`, base=`feature/parallel-foundations`. 선행 PR #1~#3 및 `feature/saramin-extraction`과의 의존을 유지한다. main 병합·배포는 하지 않았다. 기능과 문서는 작은 커밋으로 push했으며 검증 후 기본3컨테이너를 중지하고 DB/캐시와 worktree를 유지한다.
- Cursor는 사용자 예상으로 2027-01-08~09경까지 사용 가능하다. 정확한 만료/과금 설정은 미확인이다. 로그인 확인과 검토·구현 위임을 실제 수행했다. 이후에는 동일한 코드/명령을 Cursor 없이 사용할 수 있다. 이메일/토큰은 저장소에 기록하지 않는다.
- 다음: Google OAuth 로컬 설정 후 실제 로그인→지원 입력/저장→목록/상세→로그아웃을 브라우저에서 검증한다. 사람인 키가 준비되면 실제 추출도 검증한다. 외부 설정 준비와 독립적인 실제 제출 확인 API/기본 문서 구현은 계약을 먼저 맞춰 병렬 진행할 수 있다. 새 작업 때 [체크포인트](checkpoints/integration.md), Git 상태와 컨테이너를 다시 확인한다.

## 2026-12-20 이전 진행 기록 (참고)

- 현재 우선 상태: 작업 브랜치는 `feature/application-storage`다. 내부 계정 UUID 영속 연결·지원 준비 중 저장·목록/상세·소유권 검사·등록 재시도를 구현했고 V1~V3 적용, 백엔드57건·프론트9건 및 빌드, 기존 런타임 HTTP12조건을 통과했다. 아래 `feature/parallel-foundations` 시점의 미구현 설명보다 이 기록을 우선한다. 실제 Google/사람인 연결과 브라우저 조작은 미검증이다.
- 마무리 중 발견한 후속 보완: 목록이 상세 본문 전체를 반환해 큰 공고 여러 건에서 프록시 응답 제한을 넘을 수 있다. 목록 전용 요약 DTO와 프론트 검증을 함께 변경해야 한다. 이 추가 배정은 Codex 사용량 한도 오류로 담당들이 시작하지 못했으며 현재 `ApplicationStore.Results`는 아직 `List<ApplicationView>`다. 이미 구현된 저장/조회 기능 전체가 사라진 것은 아니다. 다음은 이 보완→관련 검증→문서 정합성/초안 PR 저장이다.
- 마지막 상태 재확인: backend/frontend/db 모두 healthy이며 진행 중인 테스트 명령은 없다. 이전 체크포인트의 실행 세션은 종료됐다. Cursor와 Codex는 화면에 각각 별도 사용량으로 표시되며 사용자가 제공한 화면의 Cursor/Grok Build는1% 사용, Codex는 한도 소진이다. Cursor 검토1회는 실행했지만 정량적 절감 효과는 측정하지 않았다. 이후 병렬 분담 시 Codex 한도를 고려해 Cursor 검토/구현과 직접 명령 실행을 함께 활용한다.
- Cursor 이용 가능 기간: 사용자는 다음 달 8~9일쯤까지 이용할 수 있다고 설명했다. 현재 날짜 기준 2027-01-08~09경까지라는 예상이며 정확한 만료일은 미확정이다. 사용 가능 기간에는 별도 검토·실패 분석에 활용하되 이후에도 Cursor 없이 같은 작업·검증을 수행할 수 있게 한다. 로그인 성공은 `agent status`로 확인했으며 계정 이메일/토큰을 저장소에 기록하지 않는다.
- 상시 작업 선호: 사용자는 병렬 가능한 작업을 매번 먼저 알리고 바로 활용하도록 요청했다. 루트 AGENTS와 협업 지침에 기록했다. 다음 계정/지원 저장 흐름도 계약·마이그레이션 의존성을 먼저 맞춘 뒤 계정 연결, 지원 저장/조회, 화면 작업을 분담하고 테스트 준비/별도 검토를 병행할 수 있다. 진행 요청을 받은 범위에서는 병렬 배정을 다시 승인받지 않는다. 이 지침 정리 자체로 다음 기능 구현을 시작한 것은 아니다.
- 추가 요청: 사용량 절약을 위한 Cursor CLI 활용을 조사한 뒤, SSD 교체로 사라진 것 같아 설치가 필요하다는 사용자 요청에 따라 기존 Debian WSL에 공식 Cursor CLI `2026.12.15-99da7c2`를 설치했다. 공식 배포 체크섬과 SHA-256 일치를 확인하고 사용자 영역에 설치했으며 `bash -lc`에서 `agent --version` 실행을 검증했다. 경로는 `/home/rmfjcl/.local/bin/agent`(별칭 cursor-agent). `agent status`는 `Not logged in`이다. 사용자는 PowerShell에서 `wsl -d Debian -- bash -lc 'agent login'`으로 로그인할 수 있다. 로그인·과금 설정 변경·실제 AI 호출은 하지 않았으며 실제 위임/절감량은 미검증이다. 일반 테스트는 직접 실행·요약하고, 로그인 후 실패 분석/검토 위임을 작은 범위로 시험한다. 프로젝트 실행 스택과 컨테이너는 바꾸지 않았다.
- 사용자 요청: 사람인 API 키 없이 할 수 있는 세 작업을 병렬 진행. 실제로 담당 3명을 별도 worktree/브랜치에서 실행했고 통합 담당이 변경을 검토·cherry-pick하여 함께 검증했다. 실제 경로·담당은 [협업 기록](development-workflow.md)에 있다. 담당 작업은 종료됐고 백그라운드에서 계속 실행되지 않는다.
- 현재 브랜치 `feature/parallel-foundations`, 선행 `feature/saramin-extraction`에서 분기. [초안 PR #3](https://github.com/dongjun1580/apply-track/pull/3)의 base는 `feature/saramin-extraction`이다. 선행 PR #1/#2와 사람인 주소 브랜치가 아직 main 미병합이므로 병합 시 의존 관계·base를 재확인한다. 이번에도 main 병합/배포는 하지 않았다.
- **사람인 조회 구현**: `jobextraction/application`의 입력/출력 포트·유스케이스, `adapter`의 고정 공식 HTTP 클라이언트·추출 API. 키 미설정은 외부 호출 전에 503, 잘못된 주소400, 공고 없음404, provider 한도/오류/잘못된 응답을 구별한다. 리다이렉트를 따르지 않으며 수신 크기1MiB·요청시간8초·연결시간5초를 제한한다. 진행 여부 누락은 null, 채용시/수시는 미확인으로 유지하고 원래 마감 안내를 보존한다. 실제 사람인 조회는 미검증이다.
- **인증 기반 구현**: `auth/adapter/web`의 조건부 표준 Google OIDC·세션·CSRF·상태/표시 이름·로그아웃. 설정 두 값이 모두 있을 때 로그인 활성화. Gmail 범위는 요청하지 않는다. 내부 사용자 UUID의 영속 연결·계정 테이블·실제 Google 로그인 성공은 아직 미구현/미검증이다. Google sub를 임시 소유자 ID로 사용하지 않는다.
- **화면 구현**: `/applications/new`에서 사람인 주소 조회 또는 직접 입력, 후보 수정, 누락 항목·마감 안내·오류 표시. 입력 중 조회 실패/로그아웃에도 작성값을 유지하고 이전 조회 응답의 덮어쓰기를 차단한다. 마지막 추출 출처와 현재 주소를 구별한다. 브라우저 영구 저장소는 쓰지 않는다. 실제 지원 저장 버튼/저장 API는 아직 없으며 페이지를 벗어나면 입력이 사라진다고 안내한다.
- **프록시/통합 수정**: 고정 경로만 중계하고 세션 쿠키·CSRF 헤더·Set-Cookie·로그아웃204를 처리한다. 요청8KiB·응답256KiB·15초를 제한한다. 실제 검사에서 Next의 내부 URL과 브라우저 URL 차이로 정상 POST가403되는 문제를 발견하여, 신뢰된 `FRONTEND_URL`로 출처를 검사하도록 수정하고 회귀 테스트를 추가했다.
- **검증 결과**: 컨테이너 백엔드 전체48건/실패·오류0 및 bootJar 성공(기존 도메인11, 주소22, 매핑/로컬HTTP9, 보안3, 실제 Spring/DB/HTTP3). 프론트6건/실패0 및 lint/typecheck/프로덕션build 성공. 실제 프론트→백엔드 HTTP12조건과 기존 준비 상태 검사를 통과했다. HTTP 검사에는 키 미설정503·주소400·미인증401·CSRF403·크기413·로그아웃204·이전CSRF거부가 포함된다. 합성 테스트를 실제 사람인/Google 호출 성공으로 보고하지 않는다. 브라우저 조작·시각 검증은 미실행이다.
- **저장/실행 상태**: 작은 단위로 commit/push했으며 기능 통합과 출처 수정은 `5e7e1eb`까지 원격에 저장했다. 이후 문서/체크포인트 커밋이 이어진다. 검증 후 기본 backend/frontend/db를 모두 중지하고 볼륨을 유지했다. Docker Desktop은 실행 중이고 OS 자동 시작 설정은 바꾸지 않았다. 담당 일회성 컨테이너는 제거됐으며 worktree·검증 캐시는 다음 작업을 위해 유지했다.
- **설정**: `.env.example`에 선택적 사람인/Google 값, 공개 주소와 Secure 쿠키 옵션을 추가했다. 실제 비밀값은 만들거나 커밋하지 않았다. `FRONTEND_URL`은 백엔드 로그인 완료 목적지와 프론트 Origin 검사에 함께 쓰므로 포트 변경 시 맞춘다. 실행·검증 명령은 [개발 실행](development.md)을 따른다.
- **다음 작업**: 먼저 Google 인증 계정을 내부 UUID에 영속 연결하는 계정 스키마·마이그레이션·동시 최초 로그인 정책을 구현한다. 이어 소유권이 적용된 준비 중 저장→실제 DB 재조회→목록/상세를 연결한다. 사람인 키 발급 후에는 실제 조회의 필드/종료공고/누락을 확인하고 Google OAuth 설정 후 실제 로그인·취소·로그아웃을 검증한다. 상세 업무·자격 요건 본문은 공식 API에 없어 사용자 보완 대상으로 유지한다. 파일·자기소개서·Gmail·고급 편집기/자동 제출 후속 계획은 그대로다.

재개 요청 예시: “AGENTS.md와 docs/project-context.md 최신 인수인계·docs/checkpoints/integration.md를 읽고 feature/parallel-foundations에서 Google 내부 계정 UUID 영속 연결과 지원 저장 흐름부터 진행해. 실제 외부 키 없이 가능한 검증을 먼저 하고 중간 저장을 유지해.”

## 2026-12-19 작업 종료 기록 (과거)

아래는 2026-12-19 종료 당시 기록이다. 현재 상태·다음 작업은 위 2026-12-20 최신 인수인계를 우선한다.

### 확정한 선택과 현재 구현

- 서비스 로그인은 **Google**, 최초 공고 사이트는 **사람인**, 개발 실행은 **Docker Compose**다. 기술 버전·실행 명령은 [개발 실행](development.md)을 따른다. 선택한 항목을 다음 대화에서 다시 질문하지 않는다.
- F00 실행 기반은 검증 완료. F01/F02는 지원 상태·제출 확인·휴지통/복원·마감일 도메인 일부만 구현했다. F06은 사람인 직접 공고 주소 검증·정규화까지만 구현했다. [구현 대응표](implementation-map.md)를 참고한다.
- Google 로그인·인증 사용자 매핑, 업무 DB 테이블/마이그레이션, 지원 등록/목록/상세 API와 화면, 사람인 실제 정보 조회, 파일·자기소개서·Gmail 기능은 아직 미구현이다. 현재 화면은 기반 연결 확인용이다.
- 기존 합의 유지: 공고 저장은 준비 중, 실제 제출 확인은 지원 완료. 자기소개서 문항은 캡처로, 기본 이력서·자기소개서는 파일로 받는다. 맞춤 초안은 사용자 확인 후 사용하고 실제 제출 문서는 지원별로 보관한다. Gmail은 연결 후 자동 확인하되 지원 상태 반영은 사용자 승인 후 진행한다. 오늘 마감은 빨간색으로 가장 강조하고 임박 기준 D-3은 아직 제안이다. 복잡한 편집기·채용 사이트 자동 제출은 [후속 목록](backlog.md) B01/B02로 유지한다.

### 저장·검증·실행 상태

- 저장소: [공개 GitHub](https://github.com/dongjun1580/apply-track). 현재 브랜치 `feature/saramin-extraction`, 마지막 기능 커밋 `38a6213`은 원격 push 완료다. 이번 인수인계 문서 커밋은 그 후속이다.
- 브랜치 의존: `main` → `chore/project-foundation`([초안 PR #1](https://github.com/dongjun1580/apply-track/pull/1)) → `feature/application-domain`([초안 PR #2](https://github.com/dongjun1580/apply-track/pull/2)) → `feature/saramin-extraction`. 사람인 브랜치의 PR은 아직 만들지 않았다. main 병합은 하지 않았다.
- 최근 실행: `docker compose run --rm --no-deps backend sh ./gradlew test --tests 'com.applytrack.jobextraction.domain.*' --tests 'com.applytrack.applications.domain.*' bootJar --no-daemon`. 주소 22건 + 지원 도메인 11건 = 33건, 실패·오류 0, bootJar 성공. 실제 사람인 HTTP·Google OAuth·업무 DB·브라우저 사용자 흐름을 검증한 결과는 아니다.
- 종료 확인 시 backend/frontend/db 컨테이너 모두 `exited`. 볼륨은 유지했고 Docker 엔진은 응답했다. 실행 중인 작업 명령·병렬 담당·별도 worktree는 없다. 이번 정리는 문서만 수정하여 앱 테스트를 반복하지 않는다.
- [통합 체크포인트](checkpoints/integration.md)를 함께 읽는다. 체크포인트에 표시된 HEAD와 변경 목록은 기록 직전 상태이므로 실제 `git status`와 비교한다. 비밀값·개인 참고 키트는 커밋하지 않는다.

### 다음 작업 순서와 필요한 설정

1. 현재 브랜치/변경 상태를 확인하고 [API 계약](api-contract.md)의 사람인 범위를 읽는다. 고정된 공식 API 출력 어댑터, 후보 응답 매핑, 키 미설정·한도 초과·공고 미발견·잘못된 응답 처리를 구현한다. 먼저 합성 응답으로 검증할 수 있다.
2. 실제 조회에는 별도 발급받은 사람인 access-key가 필요하다. 키 발급·서비스 신청은 아직 하지 않았으며 비밀값은 로컬 설정으로만 받는다. 키가 없다고 실제 조회 성공을 주장하지 않는다. 상세 업무·자격 요건 본문은 공식 응답 항목에 없으므로 누락을 표시하고 사용자 보완 경로를 연결한다.
3. 추출 API와 후보 확인 화면을 연결한다. 추출·확정만으로 지원 건을 저장하거나 지원 완료로 바꾸지 않는다. F06 전체 완료는 사용자 확인 흐름까지 검증한 뒤 판단한다.
4. [로그인 계약](authentication.md)에 따라 Google 로그인·소유권 연결, 첫 업무 스키마/마이그레이션, 준비 중 저장과 실제 DB 재조회·목록/상세를 진행한다. 실제 Google 검증에는 OAuth 클라이언트 설정이 필요하다. 더미 사용자로 인가를 우회하지 않는다.

재개 요청 예시: “AGENTS.md와 docs/project-context.md 최신 인수인계, docs/checkpoints/integration.md를 읽고 feature/saramin-extraction에서 사람인 공식 조회 어댑터부터 이어서 진행해. 작은 작업 단위로 체크포인트와 commit/push를 남겨.”

## 2026-12-19 최초 공고 사이트: 사람인

- 사용자가 사람인을 최초 공고 추출 사이트로 확정했다. 이전 사이트 선택 대기는 해소됐다. 공식 공고 번호 검색 API를 우선 경로로 정하고 [API 계약](api-contract.md)에 지원 주소·추출 한계·실패 처리 계획을 기록했다.
- `feature/saramin-extraction`은 선행 `feature/application-domain`에서 분기했다. `jobextraction/domain/SaraminPostingUrl`에 직접 공고 주소 검증·공고 번호 분리·정규화를 구현했다. HTTP·Spring·JPA에 의존하지 않으며 네트워크/DB/스키마 변경은 없다.
- 실제 공식 조회에는 사람인 access-key가 필요하다. 상세 업무·자격 요건 본문은 공식 API 출력 항목에 없어 사용자 보완이 필요하다. 키 발급·외부 앱 등록·실제 조회는 하지 않았다. Google 로그인·추출 HTTP API·화면·저장은 아직 미구현이다.
- 다음은 공식 조회 출력 어댑터·응답 매핑·누락/실패 안내와 후보 확인 흐름이다. 실제 API 키는 로컬 설정으로만 공급하며 비밀값을 채팅에서 요구하지 않는다. F06 전체 완료로 표시하지 않는다.
- 검증: 컨테이너에서 주소 검증 22건과 기존 지원 도메인 11건, 총 33건/실패·오류 0 및 bootJar 성공. 외부 HTTP·DB·브라우저 검증은 수행하지 않았다. URL 단위 검증에는 정상 PC/모바일, 추적값 제거, 위장 호스트, 사용자 정보/포트, 지원하지 않는 경로, 누락/중복/범위 초과 번호를 포함했다.

## 2026-12-19 Google 로그인 선택

- 사용자가 Google 계정 로그인을 선택했다. 서비스 로그인 제공자 선택을 확정하고 [로그인 계약](authentication.md)에 로그인/Gmail 권한 분리, 내부 이용자 UUID 연결, 서버 세션·CSRF·소유권 검사 기본안을 기록했다. 세션/프록시·클라이언트 설정은 구현 시 구체화한다.
- 두 번째 답변은 ‘먼저 지원할 사이트’라는 항목명만 있어 실제 사이트명은 아직 미정이다. 사람인·잡코리아·원티드·기업 채용 홈페이지 등의 선택 또는 실제 공고 주소를 질문했다. 선택을 임의로 추정하지 않았다.
- Google OIDC와 Spring Security의 공식 로그인 문서를 대조했다. 인증 코드·DB 매핑·실제 OAuth 로그인·Gmail 연결을 구현하거나 검증한 것은 아니다. Google Cloud 프로젝트·OAuth 클라이언트·유료 자원도 생성하지 않았다.
- 다음은 Google 로그인·계정 소유권 연결 코드와 첫 업무 스키마, 선택한 공고 사이트의 추출 흐름이다. 실제 Google 검증에는 별도 OAuth 클라이언트 설정이 필요하며 비밀값은 로컬 설정으로만 공급한다.

## 2026-12-19 지원 상태·마감일 도메인 구현

- 사용자 진행 요청에 따라 로그인/공고 사이트 선택에 의존하지 않는 업무 규칙을 먼저 구현했다. `feature/application-domain`은 아직 main 미병합인 `chore/project-foundation`의 후속 브랜치다. 병렬 담당·별도 worktree는 이번에도 실행하지 않았다.
- `com.applytrack.applications.domain.JobApplication`: 준비 중 생성, 실제 제출 확인, 같은 제출일 반복 확인, 다른 제출일의 묵시적 덮어쓰기 거부, 휴지통 이동/복원과 제출 상태 보존을 구현했다. 서류 보관은 제출 사실 기록의 필수 조건이 아니다. 제출일 정정 기능은 별도 후속 계약이며 아직 구현하지 않았다.
- `Deadline`: DATE/DATE_TIME/OPEN/UNKNOWN의 값 조합을 검증하고 명시적으로 받은 Clock의 시간대를 기준으로 오늘·예정·마감·상시·미확인을 구별한다. 날짜만 있으면 다음 현지 날짜부터, 정확한 시각이면 해당 순간부터 마감으로 판정한다. 미정인 D-3 임박 기준은 구현하지 않았다.
- 지원·내부 소유자 ID는 UUID로 시작했다. 로그인 제공자 ID와의 매핑·HTTP 인가·물리 PK/FK/스키마는 아직 구현하지 않았다. 업무 클래스는 HTTP·JPA·Spring·외부 SDK에 의존하지 않으며 가짜 사용자·고정 소유자 어댑터를 추가하지 않았다.
- 검증: 컨테이너에서 `test --tests com.applytrack.applications.domain.* bootJar` 실행, DeadlineTests 5건·JobApplicationTests 6건 총 11건/실패·오류 0, bootJar 성공. 실제 DB를 요구하지 않는 도메인 테스트이며 기존 Spring/DB 통합 테스트는 이번 변경에서 반복하지 않았다. HTTP·DB 저장·브라우저·공고 추출 검증은 미실행이다.
- 코드와 중간 체크포인트를 `c28f34e`로 먼저 커밋·push했다. 장시간 명령 전후에 기록했고 테스트 세션 81633은 완료됐다. 프로젝트의 세 서비스 컨테이너는 기존 exited 상태를 유지했으며 일회성 테스트 컨테이너는 종료·제거됐다.
- [초안 PR #2](https://github.com/dongjun1580/apply-track/pull/2)을 만들었다. head는 `feature/application-domain`, base는 선행 PR #1의 `chore/project-foundation`이다. main 병합은 아직 하지 않았다. 선행 PR 병합 시 이 PR의 base와 차이를 다시 확인해야 한다.
- 로그인 방식과 첫 공고 사이트/주소를 사용자에게 질문했고 응답을 기다린다. 다음은 그 답변에 맞춘 소유권·등록 재전송·첫 스키마/마이그레이션·웹/영속성 어댑터와 실제 저장/재조회다. 현재는 기능 전체 완료가 아니라 도메인 일부 구현 상태다.

## 2026-12-19 중간 저장 규칙 적용

- 사용자가 중간 저장을 자주 하도록 요청했다. 루트 지침과 개발 협업 문서에 작업 블록·장시간 명령 전후·오류/차단·5~10분 연속 작업 시 체크포인트를 남기는 규칙을 추가했다.
- `scripts/save-checkpoint.ps1`은 현재 worktree의 담당별 `docs/checkpoints/<담당>.md`에 브랜치·기존 커밋·진행/검증·실행 중 명령·막힌 점·다음 행동과 변경 파일을 저장한다. Git commit/push는 검토 후 작은 단위로 별도 수행한다. 파일은 임시 파일 작성 후 교체하여 기록이 중간에 잘리는 것을 줄인다.
- 자동 타이머·백그라운드 커밋·한도 감지 설정은 설치하지 않았다. 사용량 소진 직전의 마지막 저장과 한도 초기화 후 자동 재시작은 보장하지 않는다. 아직 병렬 담당은 시작하지 않았다.
- 저장 명령의 신규 파일 생성과 하위 폴더에서 기존 파일 교체를 실행 확인했다. Windows PowerShell의 .NET null 문자열 전달 문제를 보완했고 교체 실패 시 이전 체크포인트가 유지되는 것도 확인했다. 앱 코드는 바꾸지 않아 앱 빌드·DB 검사는 반복하지 않았다.
- 다음은 F01/F06 API·소유권·스키마 계약이다. 재개 시 담당 체크포인트와 Git/프로세스의 실제 상태를 함께 확인한다.
- 규칙 설정을 `0d9ee02`로 먼저 커밋·push한 뒤 [첫 API 계약 초안](api-contract.md)을 작성했다. 공고 추출과 저장 분리, 두 저장 버튼의 공통 API, 서버 소유권·상태 결정, 마감 유형, 목록/상세·오류·재전송 계약을 검토안으로 정리했다. 실제 API·Entity·마이그레이션은 추가하지 않았다.
- 남은 구현 전 선택은 로그인/소유권 전달, 최초 공고 사이트·추출 방식, 등록 재전송과 물리 스키마/마이그레이션, 공통 오류·페이지 형식이다. 내부 계약 제안은 사용자 확정 요구사항으로 취급하지 않는다.
- 로그인 방식과 최초 공고 사이트/주소를 사용자에게 질문했고 응답을 기다린다. `docs/checkpoints/integration.md`에 현재 진행·검증·차단·다음 행동을 저장했다. 문서 12개와 로컬 파일 링크 60개를 확인했고 앱 코드는 변경하지 않았다.

## 2026-12-19 공통 컨테이너 실행 기반 F00 구현

- 사용자가 추천안의 무료 사용 범위를 확인한 뒤 진행을 요청하여 개발 버전·구성을 확정하고 프로젝트를 생성했다. Java는 무료 배포판 Eclipse Temurin 25를 사용한다. 정확한 버전·이미지 digest와 실행 방법은 [개발 실행](development.md)에 기록했다. 실제 서버·도메인·유료 AI API는 선택/생성하지 않았다.
- `chore/project-foundation`에서 `backend/`·`frontend/`·`compose.yaml`·확인 스크립트를 구현했다. 초기화는 공식 Spring Initializr를 사용했다. npm lockfile과 Gradle Wrapper를 포함하고 호스트 Java·Node를 업그레이드하지 않았다.
- Docker Desktop을 백그라운드로 시작해 Linux 엔진 연결을 확인했다. OS 자동 시작 설정은 바꾸지 않았다. 이미 사용 중인 호스트 5432 포트는 건드리지 않고 DB는 내부 네트워크에서만 연결했다. 화면/백엔드는 기본 127.0.0.1:3000/8080이다.
- 로컬 `.env`에 생성한 DB 비밀번호는 Git에서 제외했다. 업무 테이블은 추가하지 않았고 실제 `public` 스키마 테이블 0개를 확인했다. Hibernate 자동 생성 대신 `ddl-auto=validate`를 사용하며 마이그레이션은 첫 업무 기능에서 설계와 함께 도입한다.
- 검증 완료: Compose 설정 검사와 3서비스 healthy, 실제 PostgreSQL 18.7 연결, 백엔드 통합 테스트 1건/실패 0·bootJar 성공, 프론트 lint·타입 검사·프로덕션 빌드 성공, HTTP 준비 상태/HTML 확인. DB 중단 시 백엔드와 프론트 health 모두 503, 재기동 후 양쪽 UP 및 화면 복구를 확인했다. 이는 공고 저장·JPA 업무 데이터·파일·Gmail·동시성 검증이 아니다.
- 설치 중 ESLint 9 지원 종료와 묶음 플러그인의 ESLint 10 peer 범위 충돌을 확인해 ESLint 10.17.0·공식 Next 플러그인·TypeScript ESLint로 조정했다. 최종 설치·검사는 peer 충돌 없이 통과했다. [ESLint 지원 정보](https://eslint.org/version-support/)와 실제 패키지 계약을 확인했다. Windows PowerShell에서 vendor JSON이 바이트로 반환되는 경우도 확인 스크립트에서 UTF-8로 처리했다.
- [구현 대응표](implementation-map.md)에 F00 완료와 F01~F08 미착수를 기록했다. 생성한 도메인·Entity·업무 API는 아직 없다. 후속 병렬 담당·worktree는 아직 시작하지 않았다.
- 검증 후 이 프로젝트의 backend/frontend/db 컨테이너를 모두 중지하고 `exited` 상태를 확인했다. DB·캐시 볼륨은 유지했다. Docker Desktop은 실행 중이며 OS 자동 시작 설정은 바꾸지 않았다. 브라우저의 시각·상호작용 검증은 아직 하지 않았으며 화면은 HTTP/HTML 응답으로 확인했다.
- GitHub에 `chore/project-foundation` 브랜치를 push하고 [초안 PR #1](https://github.com/dongjun1580/apply-track/pull/1)을 만들었다. 초기 구현 커밋은 `2eb45fb`다. 현재 작업 브랜치는 해당 브랜치이며 `main`에는 아직 병합하지 않았다. PR과 문서에서 로컬 검증 결과·미구현 범위를 구분했다.
- 다음 작업: F01/F06의 입력·소유권·오류·마감 정보 계약과 첫 물리 스키마/마이그레이션을 정하고 공고 확인→준비 중 저장→목록/상세 재조회를 구현한다. 지원할 공고 사이트·분석 방식, 인증, 문서 형식·보관 기간, Gmail 수집 주기는 미정이다.

아래 항목은 이전 작업 당시 기록이다. 현재 구현 상태는 위 F00 기록과 구현 대응표를 우선한다.

## 2026-12-19 컨테이너 개발 실행 선택

### 당시 버전·도구 추천 기록 — 이후 F00에서 사용자 승인 후 적용

- 공식 문서 확인 후 Java 25 LTS·Spring Boot 4.2.0, Gradle 9.9.4 Wrapper/Groovy DSL, Node.js 24 LTS/npm, Next.js 16.5.3 App Router·React 19 계열·TypeScript 5.1 이상 호환 버전, PostgreSQL 18.7을 추천했다. React·TypeScript·Node의 정확한 패치와 이미지 태그/다이제스트는 승인 후 프로젝트 생성 시 확인·고정한다. `latest`를 재현 기준으로 삼지 않는다.
- 호환성 근거: [Java LTS](https://www.oracle.com/java/technologies/java-se-support-roadmap.html), [Spring Boot 요구사항](https://docs.spring.io/spring-boot/system-requirements.html), [Gradle Java 호환표](https://docs.gradle.org/current/userguide/compatibility.html), [Next.js 설치·버전 요구사항](https://nextjs.org/docs/app/getting-started/installation), [Node 지원 릴리스](https://nodejs.org/en/about/previous-releases), [PostgreSQL 지원 정책](https://www.postgresql.org/support/versioning/). Java 25는 Gradle 9.1 이상에서 실행 지원하며 Boot 4.2는 Gradle 9.x를 지원한다. 문서 호환성 확인이며 실제 조합 빌드 검증은 아니다.
- 개발은 기존 Windows·Docker Compose로 시작하고, 배포는 핵심 흐름 검증 후 Linux 서버 한 대에 Compose·Nginx·HTTPS로 구성하는 안을 제안했다. 호스팅·서버 버전·예산·도메인은 미정이며 유료 자원은 생성하지 않았다.
- 이번 작업은 추천안 제시와 근거 조사다. 사용자 확정 전이며 앱 생성·의존성 설치·이미지 다운로드·컨테이너 실행은 하지 않았다.

- 사용자가 개발 실행 방식을 컨테이너로 선택했다. Windows에서 백엔드·프론트엔드·개발 DB를 Docker Compose로 구성하는 기본안을 준비한다. 이 선택으로 배포 서버·환경이나 앱/이미지 버전까지 정한 것은 아니다.
- 확인한 설치 상태: Docker CLI 29.9.2, Compose v5.6.1. 이는 현재 PC의 관찰값이며 앱 버전 선정 결과가 아니다. Docker 엔진 정보 조회는 Linux 엔진 파이프 연결 실패로 종료되어 실제 컨테이너 실행은 검증하지 못했다.
- 이번에는 실행 방식을 문서에 반영하고 설치·연결 상태를 조회했다. 설치·Docker 시작·이미지 다운로드·컨테이너 생성·앱 프로젝트 생성은 수행하지 않았다.
- 다음 작업은 Java·Spring Boot·Node.js·Next.js·PostgreSQL과 빌드/패키지 도구, 개발 이미지 구성·배포 계획을 묶어 정하는 것이다. 추천 요청 시 공식 자료로 호환성을 확인한다. 이후 엔진 실행 상태 확인과 공통 Compose/앱 기반을 준비한다.

## 2026-12-19 삭제 정책 확정과 GitHub·병렬 개발 준비

- GitHub 업로드 완료: 사용자가 공개 저장소 생성을 명시하여 [dongjun1580/apply-track](https://github.com/dongjun1580/apply-track)을 PUBLIC으로 생성했다. 기본 브랜치는 `main`, 원격은 `origin`이며 초기 커밋 `a4b10d9`를 push했다. 원격 main과 로컬 HEAD의 커밋 일치 및 PUBLIC 상태를 조회로 확인했다. 서비스 배포·기능 구현·병렬 작업 시작을 의미하지 않는다.

- 사용자 승인: 기본 문서는 재사용 목록에서 제거하되 지원별 실제 제출 서류 유지. 지원 건은 휴지통으로 이동하고 복구 가능하며 영구 삭제 시 연결된 문항·작성본·제출 서류·일정·할 일 삭제. Gmail 해제는 자동 확인 중단·자격 증명 제거이며 기존 지원·서류는 유지한다.
- 데이터 모델 5절·지원 삭제 흐름에 반영했다. 휴지통 속성과 제출 상태를 구분하고 공유 파일을 지원 건 삭제에 연쇄 삭제하지 않는 구현안을 기록했다. 보존 기간·자동 휴지통 비우기·감지 참조 정리 세부 계약은 미정이다.
- Git과 GitHub CLI 사용 및 `dongjun1580` 계정 로그인 상태를 확인하고 로컬 저장소를 `main`으로 초기화했다. 생성 전에는 같은 이름의 원격이 조회되지 않았으며 이후 사용자 선택으로 공개 저장소를 생성했다.
- `.gitignore`·`.gitattributes`와 [개발 협업 방식](development-workflow.md)을 준비했다. 통합 담당과 기능 담당 3명, 기능별 브랜치/별도 worktree, 공통 계약·마이그레이션·DB/포트 조율을 제안했다. 실제 기능별 브랜치·worktree·담당 실행은 아직 없다.
- 초기 커밋 대상으로 프로젝트 문서·Git 설정 10개 파일을 확인했다. 문서 7개/로컬 링크 41개 확인과 staged diff 공백 검사를 통과했다. 개인 키트·실제 업로드 파일·연동 자격 증명은 커밋 대상에 없다. 초기 문서 업로드를 완료했다.
- 현재는 앱 생성 전이며 버전·실행/배포 환경이 미정이다. 다음은 F01/F06 API·기술 환경·공통 기반을 준비하는 것이다. 병렬 구현은 공통 계약과 기반이 준비된 뒤 시작한다.

## 2026-12-19 ERD·아키텍처 재검토

- 후속 대조 검토에서 추가 보완했다. 면접 전 공고 확인을 위해 실제 제출 시 공고 정보도 고정 보관하는 안을 제안했다. 승인 요청 재전송은 기존 소유권·승인 내용·처리 결과를 먼저 확인하고, 미처리 요청에만 현재 대상 revision 검사를 적용하도록 순서를 명시했다. 서비스 흐름의 날짜만/정확한 시각 마감 설명도 정합성을 맞췄다. 변경 문구·문서 대응을 확인했으며 실행 검증은 하지 않았다.

- 사용자 요청으로 기존 [데이터 모델](data-model.md)과 [서비스 흐름](service-flow.md)을 다시 대조했다. 발견 사항 R01~R08과 보완 위치는 데이터 모델 7절에 기록했다. 기존 제품 합의는 유지하며 신규 관계·제약·처리 방식은 검토용 설계 제안이다.
- 주요 보완: 캡처와 공통 파일 상태 관계, 현재 선택 문서와 생성 당시 입력의 분리, 문항/공고 스냅샷과 작성 revision, 실제 제출 파일/확정본 고정 참조, 감지 후보/승인 값·반영 대상 구분, 실제 변경 대상의 동시 수정 검사.
- 메일 수집 진행 위치와 화면의 최근 성공 시각을 분리했다. 페이지 수집·분석 실패 재시도, 연결 해제/재연결 중 늦은 작업 저장 방지와 감지 중복·승인 원자성 계약을 보완했다. 자동 확인과 사용자 승인 후 반영이라는 합의는 그대로다.
- 기존에는 상세 아키텍처가 없었다. [아키텍처 검토 초안](architecture.md)을 새로 작성해 단일 백엔드 안의 기능 경계·입력/출력 포트·자동 실행 주체·외부 호출과 DB 트랜잭션·파일 실패 복구 경계를 구체화했다. 프레임워크 적용 위치·인증·배포·실행 주기는 여전히 미정이다.
- 원문/파일 보존 기간, 기본 문서/지원 삭제, 사이트·파일 형식, 분석 방식, 수집 주기·최초 범위는 이번 검토만으로 확정하지 않았다. 문서가 여러 개 생긴 것을 설계 승인·구현 완료로 취급하지 않는다.
- 검증 범위: 문서 6개에서 로컬 파일 링크 38개, 코드 블록 닫힘, ERD 관계 31개와 논리 자원 19개의 설명 표 대응을 표준 라이브러리 스크립트로 확인했다. F01~F08·B01~B02 유지와 현재 서비스 흐름의 자동 수집 설명도 확인했다. 관계의 업무 의미·확정/제안 구분은 문서 대조로 검토했다. 이는 Mermaid 렌더러 검증이 아니다. DB·Entity·마이그레이션은 없으며 렌더링·DDL·파일·메일·생성·동시성 동작 검증은 하지 않았다.
- 다음 작업: 미정 삭제·보존 정책을 정리하고 F01/F06 첫 흐름에 필요한 API·물리 제약·검증 조건부터 구체화한다. 파일·생성·메일은 각 흐름에 착수할 때 해당 설계의 제약/실패 복구를 구현·검증한다. 설치·앱 생성 전 기술 버전과 실행/배포 환경 합의는 여전히 필요하다.

## 2026-12-19 서비스 흐름 설계 초안 작성

### 후속 합의: 공고 입력과 캡처 기반 지원 준비

당시 합의·작성 기록이다. 현재 문서 상태와 다음 작업은 위 재검토 기록을 우선한다.

- 개발 순서 제안에 동의하여 다음 설계로 진행했다. [데이터 관계 설계 초안](data-model.md)을 작성했다. 개념 ERD, 논리 데이터 후보, 버전·제출 서류 고정 참조·메일 중복·원자적 반영, 삭제/보존 미정 사항과 F01~F08 대응을 정리했다. ERD 내부 구조는 검토안이며 물리 테이블·타입·DDL은 확정하지 않았다.
- 이번 검증은 문서 링크와 요구 흐름/관계의 문서 대조다. DB·Entity·마이그레이션이 없으며 실제 DB 제약·파일·연동·도식 렌더링은 검증하지 않았다. 다음은 기본 문서 삭제 시 제출 서류 유지, 지원 건 삭제 시 처리 등 보존 정책을 정하고 상세 API로 연결하는 것이다.
- 기본 이력서·자기소개서는 한 번 업로드하고 여러 공고에서 선택·재사용한다. 지원 준비는 중간 저장 후 이어서 작성할 수 있다. 사용자 승인으로 확정했다.
- 자기소개서 검토 화면의 문항별 편집·수정 요청·기존본 보존 재생성·중간 저장·확정·복사를 사용자 승인으로 확정했다. 생성 실패 시 기존 답변 유지, 제한 초과 안내, 확정·복사 후 준비 중 유지도 확정했다. 정확한 글자 수 기준과 확정 후 수정 버전 계약은 보완할 사항이다.
- 지원 상세 화면의 실제 제출 확인·서류 보관·면접 전 열람을 사용자 승인으로 확정했다. 기존 파일/확정본 선택 또는 최종 파일·텍스트 저장, 서류 없이도 제출 사실 기록 후 보관 안내, 공고·문서·일정 함께 보기를 제공한다. 사용자 화면 표현은 ‘실제로 제출한 서류 보관’이며 자기소개서에는 ‘이 확정본으로 제출했어요’를 제공한다.
- 최신 Gmail 합의: 연결 후 버튼을 누르지 않아도 자동으로 메일을 확인한다. 결과·일정은 사용자 승인 후 해당 지원 건에 반영한다. 앞서 제안했던 버튼 중심 수집 방식을 대체한다. 자동 확인 주기·최초 수집 범위·원문 보존 정책은 미정이다. 감지 목록의 근거/변경 전후 비교와 승인·수정 후 반영·무시·보류는 유지한다.
- 수집 범위·기본 처리 규칙 초안을 추가했다. 최초 최근 30일과 기간 변경, 이후 마지막 성공 시점 기준·실패 재시도, 재조회 중복 방지, 해제 후 기존 지원/제출 서류 유지, 원문 장기 보관 기본 제외는 제안이며 검토 전이다. 정확한 근거/원문 보존·삭제 기간은 미정이다.
- 면접 일정·확인할 일 화면을 사용자 승인으로 확정했다. 목록 상단 다가오는 일정, 상세의 장소/접속 정보/준비물, 결과 확인 링크와 사용자 완료 표시, 해당 지원 공고·실제 제출 서류로 이동을 제공한다. 메일 일정 추가/변경은 승인 후 적용하고 시간 경과나 링크 열기로 결과를 추정하지 않는다.
- 주요 화면 기본 동작을 1차 합의했다. 서비스 흐름 9절에 첫 버전 개발 순서·범위 제안을 추가했다. 공고 저장→자기소개서 준비→실제 제출 서류 보관→자동 Gmail 추적→통합 검증 순서이며 모든 구현은 미착수다. 지원 사이트·파일 형식 제한은 검토용 제안이고 아직 구체적 선택은 없다.
- 다음 설계는 개념·논리 ERD 초안→상세 API→작업별 완료 조건이다. 관계·문서 버전·소유권·삭제 정책을 도출하며 인증·자동 수집 주기/범위·원문/파일 보존·분석 방식은 미정으로 유지한다. 버전·실행/배포 환경은 설치·프로젝트 생성 전에 확인한다. 이번 검증은 문서의 합의/제안 구분과 작업 ID 대응 확인이며 실제 UI·DB·파일·외부 연동은 미검증이다.
- 공고 등록 화면 확정: 주소 입력 → 정보 가져오기 → 회사·모집명·업무·자격 요건·마감일 확인·수정. ‘저장하고 지원 준비’는 준비 중 저장 후 업로드 화면, ‘저장’은 준비 중 저장 후 목록으로 이동한다.
- 추출 실패·누락은 이유 안내와 직접 입력으로 보완한다. 기존에 저장한 주소면 본인의 기존 건을 보여 주되 별도 지원 건 저장도 허용한다. 문서 반영과 두 저장 경로의 상태·이동 일관성을 확인했으며 실제 추출·저장은 미구현이다.
- 지원 준비의 기본 문서 재사용과 중간 저장은 위 최신 합의로 확정했다. 문항 판독 결과 확인과 초안 생성 전 필요한 입력·실패 상태의 세부 계약은 화면 설계에서 보완한다.
- 지원 목록은 마감 날짜와 남은 기간을 함께 표시한다. 오늘 마감은 빨간색으로 가장 강하게, 마감 임박은 강조색으로 표시한다. 임박의 주황색·D-3~D-1 기준은 세부 제안이다. 색상뿐 아니라 상태 문구도 표시한다.
- 준비 중 공고는 가까운 마감 순으로, 지원 완료 건은 따로 모아 본다. 상시 채용과 마감일 미확인을 구분하며 마감 경과가 제출 상태를 바꾸지 않는다. ‘지원 완료’ 버튼으로 실제 제출을 확인한다.
- 이번 변경은 목록·마감 표시 정책 문서화이며 UI 구현·색상 대비·시간 경계 동작 검증은 아직 수행하지 않았다. 다음 화면 설계에서 정확한 임박 기준·색상값과 마감/상시/미확인 건의 배치를 구체화한다.
- 캡처는 자기소개서 문항 화면만 받는다. 기본 이력서와 기본 자기소개서는 파일로 받는다. 허용 파일 형식·용량·분석 방식은 미정이다.
- 공고 저장 시 ‘준비 중’, 사용자가 실제 제출을 확인하면 ‘지원 완료’로 변경한다. 지원 완료는 제출 사실이며 전형 종료와 구별한다.
- 확정 자기소개서를 복사해 사용하고 실제 제출 최종본을 지원별로 보관한다. 기본 문서·초안·제출본을 구분하여 기본 문서 수정 후에도 제출본은 유지한다.
- 전체 플로우는 1차 정리 완료로 두고 다음 작업은 화면 설계다. 지원 목록/공고 등록/지원 준비/자기소개서 검토/지원 상세/메일 검토·연결 설정의 입력·버튼·정상 및 실패 상태를 정의하고, 그 결과로 ERD·상세 API·MVP 작업 순서를 구체화한다.
- 검증: 확정 문구와 플로우 도식의 일치 여부를 문서 수준에서 확인했다. 실제 파일 업로드·이미지 판독·문서 생성·저장 검증은 아직 수행하지 않았다.

아래는 이전 논의 기록이며 위 최신 확정 사항을 우선한다.

- 공고 주소로 회사·모집명·요건·마감일 등을 자동 추출하고 확인·보완하는 방향으로 변경했다. 기존 초안의 공고 링크 자동 입력 후순위 제안은 대체됐다.
- 지원 준비는 사용자가 캡처를 보내면 받아서 진행한다. 캡처 대상·원본 파일 병행 여부·분석 방법은 상세 설계에서 정한다. 실제 이미지는 아직 받거나 검증하지 않았다.
- 지원별 이력서 확인, 기본 자기소개서를 공고에 맞게 수정하고 사용자 확인 후 사용, 면접 전 실제 제출 문서 확인을 제품 방향에 포함했다. 기본 문서·초안·제출본 분리와 구체적 보관 방식은 설계 제안이다.
- 복잡한 문서 편집기(B01)와 채용 사이트 자동 제출(B02)은 사용자가 지정한 후속 개발이다. [후속 작업 목록](backlog.md)에 미착수로 기록했으며 다음 범위 검토 때 함께 확인한다.
- 서비스 흐름의 목표·도식·등록·화면/API 후보·개념 데이터·작업 목록을 갱신했다. F06~F08을 추가했으며 기존 ID는 유지했다. F01~F08 모두 미착수다. 확장된 범위에 맞춰 한 달 MVP와 구현 순서를 재조정해야 한다.
- 확인: 변경 문구와 문서 링크 대상 확인. 앱·이미지 분석·공고 추출·문서 생성·파일 저장·Gmail 연동은 구현/실행하지 않았다.
- 다음 작업: 캡처 입력 대상과 지원 준비 화면·문서 수명을 구체화하고 F01~F08의 MVP 포함 범위를 정한다. 이어서 화면·ERD·API 상세 설계를 진행한다. Gmail 승인 정책과 기술 버전·환경은 여전히 미정이다.

- 사용자가 흐름 설계 진행을 요청하여 [서비스 흐름과 MVP 설계 초안](service-flow.md)을 작성했다. 전체 흐름, 지원 관리, Gmail 연결·해제, 수집·분석, 감지 검토·반영, 화면·개념 데이터·API와 구현 순서를 연결했다.
- 기존 확정 방향과 이번 제안을 구분했다. 사용자 확인 후 반영, 수동 메일 확인, 전형/지원 전체 상태/확인할 일 분리, 수집 중복·충돌·부분 실패 처리 등은 검토용 제안이며 아직 사용자 확정 사항이 아니다.
- F01~F05는 신규 작업 ID 초안이고 구현은 모두 미착수다. 정식 ERD·물리 테이블·상세 API 명세·일정 WBS는 작성 전이다. 앱 소스·빌드·DB·실제 Gmail 연결은 여전히 없다.
- 확인 범위: 문서의 기존 합의와 제안 구분, 로컬 링크 대상 존재, 실패 후 상태와 완료 조건의 문서 포함 여부. 실행 테스트·메일 분석 정확도·OAuth/API·DB 저장 검증은 수행하지 않았다.
- 다음 작업: 초안을 기준으로 승인 후 반영 여부, 수집 실행 방식·최초 범위, 일정·확인할 일의 MVP 포함 여부를 먼저 논의한다. 이후 인증·분석 방식·메일 보존 정책을 정하고 화면·ERD·상세 API로 구체화한다. 버전·실행/배포 환경은 설치·앱 생성 전에 확인한다.

## 2026-12-17 요구사항과 자동 추적 사전 조사

### 후속 논의: 서비스 플로우와 설계 산출물

- 사용자는 서비스 플로우를 간단한 개념도보다 정교하게 구체화하기를 원했다. 다음 작업은 전체 서비스 흐름과 기능별 상세 흐름을 먼저 정리하는 것이다. 이번 대화에서는 문서로 보존했으며 상세 설계 확정이나 구현은 하지 않았다.
- 대화에서 검토한 산출물은 서비스 구성도·서비스 플로우, ERD, WBS, 백엔드 아키텍처, 프론트엔드 아키텍처다. 서로 대체하는 문서가 아니다. 서비스 구성도는 구성 요소와 연결, 플로우는 사용자 행동과 처리 분기를 설명한다.
- 백엔드는 헥사고날 방향만 확정했고 상세 구조는 미설계다. 프론트엔드는 Next.js·React·TypeScript 기본 방향만 있으며 화면·컴포넌트·API 호출·상태 관리 구조는 미설계다.
- 1인 개발 WBS는 작업·완료 조건·예정일·진행 상태 정도로 관리하자는 제안이다. 실제 작업 목록과 일정은 아직 작성하지 않았다.

상세 플로우 작성 시 다룰 범위(제안):

| 흐름 | 포함할 내용 |
|---|---|
| 전체 서비스 | 서비스 진입 → 지원 관리 → Gmail 연동 → 메일 확인 → 결과 반영 |
| 지원 내역 관리 | 등록 → 목록·상세 조회 → 수정 → 삭제, 필수 입력 오류 |
| Gmail 연동 | 연결 동의 → 성공·실패 → 연결 해제, 권한 만료 |
| 메일 자동 추적 | 수집 → 관련 메일 판별 → 지원 건 연결 → 단계·결과·일정 추출 |
| 감지 내용 확인 | 감지 내용 표시 → 승인·수정·무시 → 지원 내역 반영 |

자동 추적 상세 흐름 초안(아래 처리 방식은 미확정 제안):

1. Gmail 연결 후 메일을 수집한다. 채용과 무관한 메일은 처리 대상에서 제외한다.
2. 이미 처리한 메일인지 확인해 중복 반영을 방지한다.
3. 기존 지원 건과 연결할 후보를 찾는다. 후보가 없으면 사용자에게 연결 또는 신규 등록을 요청하고, 여러 개면 선택을 요청하며, 하나면 연결 후보로 제시한다.
4. 메일을 분석한다. 합격·불합격 명시는 전형·결과 변경 후보, 일정 안내는 일정 등록·변경 후보, 결과 조회 안내는 `결과 확인 필요`와 확인 링크, 판단하기 어려운 내용은 직접 확인 대상으로 표시한다.
5. 사용자가 승인하면 반영하고, 수정하면 수정한 내용을 반영하며, 무시하면 기존 지원 내역을 유지한다.

- 확정 원칙: 명시된 결과와 결과 조회 안내를 구별하고, 메일이 없다는 이유로 불합격으로 추정하지 않는다.
- 미확정: 사용자 확인 후 반영을 필수로 할지, 연결 후보의 자동 확정 여부, 연결 실패 시 처리, 중복 판정 기준, 수집 시점·범위, 분석 방법. 위 초안을 이미 합의된 요구사항으로 취급하지 않는다.
- 다음 설계에서는 정상 흐름뿐 아니라 연결 실패·권한 만료·모호한 지원 건·판단 불가·중복 처리 후 남는 상태를 구체화한다. 흐름에서 필요한 화면·데이터·API를 도출한 후 ERD·아키텍처·WBS로 연결한다. 이번에는 메일 분석이나 Gmail 실제 연동을 검증하지 않았다.

- 실제 사례 수동 검토: 사용자가 제공한 LG Careers 결과발표 안내 스크린샷에서 회사(LG전자), 모집명([생산기술원] 금형 가공 / 조립 기능직 신입사원), 결과 게시 안내, 확인 경로(LG Careers → 나의 정보관리 → 공고지원목록)를 식별했다. 합격·불합격 및 해당 전형 단계는 본문에 명시되지 않아 확정할 수 없다. 기대 처리는 `결과 확인 필요`다. 기존 지원 건과의 연결은 회사·모집명으로 후보를 찾되 동일 공고 복수 지원 등 모호한 경우 확인이 필요하다.
- 위 사례는 이미지의 사람이 읽은 내용에 대한 검토다. Gmail 원문/API 수집 또는 자동 파싱 성공을 뜻하지 않는다. 화면 하단에 메일 내용 잘림이 표시되어 전체 본문·실제 링크 URL은 확인하지 못했다. 개인 수신자 정보와 원본 이미지는 저장소에 기록하지 않았다.
- 사용자 합의: 직접 지원 현황 관리와 이메일 기반 자동 추적을 결합한다. 메일에 해당 전형의 합격·불합격이 명시되면 결과를 감지하고, 결과 조회 안내만 있으면 `결과 확인 필요`와 확인 링크를 제공한다. 메일이 없으면 `결과 미확인`을 유지하며 불합격으로 추정하지 않는다.
- 위 합의는 제품 방향이다. 자동 감지 후 즉시 상태를 변경할지 사용자 확인을 거칠지, 지원 건 연결 규칙과 상세 권한 방식은 미정이다. 모든 회사의 결과 수집을 보장하지 않는다.
- 사용자는 직접 관리와 자동 추적을 함께 원한다. 공고 링크 정보 추출만으로는 지원 이후의 수고를 충분히 줄이지 못한다는 문제를 논의했다.
- 자동 추적의 첫 수집 경로는 이메일로 합의했고, 사용자는 Gmail을 선택했다. 첫 연동 대상은 Gmail이며 세부 MVP 범위는 미확정이다.
- 공식 문서 조사: 사람인 공개 API는 채용정보 제공용이다. 공개 문서에서 개인 지원 결과 조회 API는 확인하지 못했다. 비공개 제휴 가능성까지 부정하는 결론은 아니다.
- 사람인 도움말은 기업 별도 채용 홈페이지 지원 내역이 사람인과 연동되지 않는다고 안내한다. 사이트 하나의 연동으로 모든 지원 결과를 수집할 수 있다고 가정하지 않는다.
- Gmail API는 승인받은 계정의 메일 검색을 지원한다. gmail.readonly는 제한된 권한이며 공개 서비스의 검증 및 서버 데이터 처리에 따른 보안 평가 요건을 검토해야 한다. 개인 시험과 공개 서비스 준비를 구분한다.
- 이번 검증은 공식 문서 기반의 가능성 조사다. 실제 로그인, OAuth 연결, API 호출, 결과 이메일 추출·지원 건 연결 정확도 실험은 수행하지 않았다. 앱 소스와 실행 환경은 여전히 없다.
- 다음 검증: 개인정보를 제거한 실제 Gmail 접수·합격·불합격·결과조회 안내 메일로 회사/공고 연결, 단계/결과/일정 추출 가능성을 평가한다. 결과조회 링크만 있는 메일과 같은 회사 복수 지원은 별도 확인 대상으로 둔다. 실제 연동은 Google Cloud OAuth 설정 및 테스트 사용자 연결 후 검증한다. 계정 비밀번호를 서비스에 받는 방식으로 구현하지 않는다. 앱 생성 전 기술 버전·실행 환경 합의는 여전히 필요하다.
- 근거: https://oapi.saramin.co.kr/guide/info , https://m.saramin.co.kr/help-word/view?idx=1168&inquiryCode=0&keyword=&list_idx=79&memberCode=0&more=&page=1 , https://developers.google.com/workspace/gmail/api/guides/filtering , https://developers.google.com/workspace/gmail/api/auth/scopes

## 확정된 목표

- 프로젝트: Apply Track, 개인용 취업 지원 현황 관리 웹 서비스.
- 사용자 목적: 백엔드 취업용 포트폴리오. 개발 기간은 약 한 달이며 시작일과 종료일은 아직 정하지 않았다.
- 사용자가 요청한 핵심: 본인이 지원한 내역, 마감일, 합격·불합격 등 진행 현황 관리.
- 기본 기술: Java · Spring Boot · Spring Data JPA · PostgreSQL. 프론트엔드 기본값은 Next.js · React · TypeScript.
- 백엔드 아키텍처: 헥사고날(Ports and Adapters). 아직 구현된 구조가 아니라 개발 지침으로 정해진 상태다.
- 도메인·애플리케이션이 내부 계약을 소유하고 웹·영속성 어댑터가 의존한다. 모든 클래스의 인터페이스화나 멀티모듈은 강제하지 않는다.

## 현재 파일과 완료한 작업

- 프로젝트 위치: `H:/apply-track`.
- 개발 규칙: [AGENTS.md](../AGENTS.md). 프로젝트 소개: [README.md](../README.md).
- 개인 키트 위치: `H:/study-agent-kit`. 기존 `.agents`, 학습용 `docs`, `scripts`, HTML 요약노트와 키트의 AGENTS/README를 함께 이동했다.
- 원본 72개 파일의 이동 전후 SHA-256 일치를 확인했다.
- `py -3 H:/study-agent-kit/scripts/check-development-kit.py` 통과: 파일 72개, Markdown 25개, 내부 링크 160개, 원본 HTML 30개, 첨부 자료 12개 확인.
- 프로젝트 지침에서 외부 키트의 AGENTS와 스킬을 읽도록 연결했다. 개인 키트는 프로젝트에 복사하거나 커밋하지 않는다.
- [서비스 흐름](service-flow.md), [개념·논리 데이터 모델 초안](data-model.md), [아키텍처 검토 초안](architecture.md), [후속 작업](backlog.md)이 있다. F01~F08 작업 ID와 완료 조건 후보는 서비스 흐름 8절에 정리했다.
- 앱 소스·Compose·Wrapper·npm lockfile·실행/검증 명령·기반 통합 테스트가 있다. 실제 PostgreSQL 접속과 빈 업무 스키마를 확인했다. 물리 업무 테이블 명세·상세 업무 API 계약·일정 WBS·마이그레이션은 아직 없다.
- 작업 유형은 기존 설계 구현이 아닌, 요구사항부터 설계하는 새 프로젝트다.

## 제안과 확정 사항 구분

이전 대화에서 다음 기능과 일정은 제안했지만 상세 범위는 아직 사용자와 확정하지 않았다.

- 제안 기능: 회원가입·로그인, 지원 내역 CRUD, 전형별 일정·결과, 상태 필터·마감일 정렬·집계, 마감 알림.
- 과거에는 결과 직접 입력부터 시작하고 이메일 자동 수집은 후순위로 두자는 제안이 있었다. 이후 직접 관리와 Gmail 자동 추적을 결합하는 제품 방향으로 합의했다(위 최신 논의 참고). 상세 MVP 범위는 여전히 미정이다.
- 일정 초안: 1주 차 요구사항·설계·기반, 2주 차 지원·전형 관리, 3주 차 조회·알림·검증, 4주 차 배포·문서·시연. 범위 확정 후 조정한다.
- 인증 방식, 상태 변경 규칙, 전형 이력 보관, 알림 채널·시점·중복 방지 방식은 미정이다.

## 환경과 미정 사항

- 현재 작업 환경: Windows, PowerShell. 작업 폴더 `H:/apply-track`.
- Java·Spring Boot·Node.js·Next.js·PostgreSQL 버전과 빌드 도구·패키지 관리자: 미정.
- 앱 실행 위치(Windows/WSL/컨테이너), 개발 DB 구성: 미정.
- 배포 여부·시점, 서버·호스팅·OS, 비용 범위, 도메인·HTTPS: 미정. 기본 배포 기술 후보는 Linux · Docker · Compose · Nginx.
- 프로젝트 생성·설치 전에 기술 버전과 배포 환경을 묶어서 확인한다. 추천을 요청받으면 당시 공식 자료로 호환성을 확인한다.
- 개발 도구 설치 여부와 앱 실행 가능 여부는 아직 검사하지 않았다.

## 다음 작업 순서

0. [서비스 흐름](service-flow.md)의 주요 화면 기본 동작은 1차 합의했다. [데이터 모델](data-model.md) 7절과 [아키텍처 초안](architecture.md)의 보완안을 확인하고 실제 삭제·보존 등 미정 정책을 좁힌다. 아직 제안인 내부 설계를 확정 요구사항으로 취급하지 않는다.

1. 추가된 공고 주소 추출 → 캡처 기반 지원 준비 → 맞춤 자기소개서 확인 → 제출본 보관 → Gmail 추적 흐름을 기준으로 한 달 MVP를 재조정한다. 회원·일정·알림의 범위도 정하고 [후속 작업 목록](backlog.md)의 B01·B02가 빠지지 않게 유지한다.
2. 입력 항목과 업무 규칙을 정한다. 회사·직무·공고 링크·지원일·마감일의 필수 여부, 마감일 없는 공고, 날짜 기준, 허용 상태 변경, 수정·삭제와 소유권 정책을 정리한다.
3. F01/F06 첫 흐름의 상세 API·물리 제약·검증 조건을 구체화하고 나머지 흐름은 착수 시 단계적으로 연결한다. 문서 작성만으로 기능 완료로 표시하지 않는다.
4. 버전·환경 합의 후 프로젝트를 생성한다. 첫 구현은 지원 한 건을 등록하고 실제 DB에서 재조회해 화면에 표시하는 흐름을 목표로 한다. 인증 도입 여부에 따라 선행 작업을 조정한다.
5. 핵심 흐름 검증 후 전형 관리, 조회 기능, 합의한 알림 순으로 확장한다. 배포·포트폴리오 정리 시간을 확보한다.

## 다음 대화 시작 문구

> AGENTS.md와 docs/project-context.md, docs/service-flow.md, docs/data-model.md, docs/architecture.md를 읽고 Apply Track 개발을 이어가자. ERD·아키텍처 재검토 보완안과 미정 삭제·보존 정책을 확인하고 F01/F06 첫 흐름의 API·물리 제약·검증 조건을 구체화해줘. 문항은 캡처, 기본 문서는 파일, 제출 서류는 당시 버전 보관, Gmail은 자동 확인 후 사용자 승인 반영이다. 기술 버전·실행/배포 환경은 설치·앱 생성 전에 확인하고 개인 키트는 필요한 자료만 참고해.
