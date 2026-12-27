# 로컬 컨테이너 개발

## Gemini 무료·검토 전송문 설정 (현재 기본)

기본 생성 제공자는 Gemini이며 OpenAI 플래그로 자동 대체하지 않는다. Gemini는 `.env`의 `GEMINI_API_KEY`, `GEMINI_LETTER_GENERATION_ENABLED=true`, `GEMINI_FREE_TIER_CONFIRMED=true`가 모두 준비돼야 활성화된다. 기본값은 키 없음/false/false다. 무료 확인값은 운영자가 **결제 연결 없는 무료 프로젝트**임을 확인했다는 뜻이며 앱이 Google 계정의 과금 상태를 검증하지는 않는다. 무료 한도 소진 시 중단하고 유료 모델로 자동 전환하지 않는다.

대화에 노출한 키는 폐기/재발급하고 새 키는 로컬 비공개 `.env`에만 넣는다. 저장소·채팅·Cursor에 키를 전달하지 않는다. 설정 후 `docker compose up -d --force-recreate backend`로 반영한다. 사용자는 전송문에서 개인정보·민감·기밀정보를 제거하고 직접 확인해야 한다. 원본 문서/추출은 유지하며 확인한 글은 작업 입력으로 서버에 저장되고 Gemini에 전송된다. [계약](gemini-reviewed-transmission-contract.md)·[검증](gemini-reviewed-transmission-validation.md)을 따른다. 실제 로그인·키·무료 모델 품질은 미검증이다.

## OpenAI 자기소개서 생성 설정

아래는 이전 어댑터의 참고 설정이다. 현재 기본 DI는 Gemini이므로 이 값만 설정해도 OpenAI로 전환되지 않는다. 유료 OpenAI 활성화는 사용자 무료 선호에 따라 보류했다.

`OPENAI_LETTER_GENERATION_ENABLED`는 기본 `false`다. 활성화하려면 로컬 비공개 `.env`에서 `OPENAI_API_KEY`를 설정하고 `OPENAI_LETTER_GENERATION_ENABLED=true`로 변경한 뒤 `docker compose up -d --force-recreate backend`를 실행한다. 키를 채팅·커밋·로그에 넣지 않는다. OpenAI 프로젝트의 결제·모델 접근 권한도 필요하며 ChatGPT 구독과 별도 과금된다. 현재 실제 키/유료 호출은 검증하지 않았다.

고정 모델은 `gpt-5.4-mini-2026-03-17`이며 월$5는 앱 전체의 UTC 월 예산이다. 호출당$0.10 사전 예약과 출력8000토큰 상한을 사용한다. 이 값은 공급자의 청구 상한이 아니며 다른 앱의 호출·세금·환율을 포함하지 않는다. 응답 불명 시 예약을 보존하고 자동 재호출하지 않는다. 키/플래그가 없어도 기존 문서·후보 조회와 가져오기는 유지한다. 자세한 정책은 [연결 계약](openai-letter-integration-contract.md)을 따른다.

Windows의 Docker Desktop Linux 엔진과 Docker Compose를 사용한다. 호스트에 프로젝트용 Java·Node.js·PostgreSQL을 추가 설치하지 않고 컨테이너에서 빌드·실행한다. 로컬 실행 설정이며 실제 서버 배포 설정은 아니다.

backend는 Docker 내장 `init: true`를 사용해 프로세스 신호 전달과 고아 자식 회수를 맡긴다. 기존 이미지·서비스·패키지 버전은 유지하며 별도 프로그램을 설치하지 않는다. `compose run` 테스트에도 같은 옵션이 적용된다. 원리와 설정은 [Docker init 문서](https://docs.docker.com/reference/compose-file/container-spec/#init)를 따른다. OCR 가짜 CLI의 손자는 한 번만 생성하고 PID를 원자적으로 기록하며, 자손 생성 지연을 감안한3초 timeout에서도 부모·자식·손자 종료와 후속 호출 단언을 유지한다.

## 1. 고정한 버전

| 항목 | 버전과 관리 위치 |
|---|---|
| Java | Eclipse Temurin 25, `backend/Dockerfile.dev`의 이미지 digest 고정 |
| Spring Boot | 4.2.0, `backend/build.gradle` |
| Gradle | 9.9.4 Wrapper, Groovy DSL |
| Node.js / npm | 24.24.0 / 이미지에 포함된 npm 11.21.3, `frontend/Dockerfile.dev`의 digest 고정 |
| Next.js / React | 16.5.3 / 19.3.1 |
| TypeScript / ESLint | 5.9.3 / 10.17.0. TypeScript ESLint parser와 Node.js peer 범위를 확인하여 선택 |
| PostgreSQL | 18.7-bookworm, `compose.yaml`의 digest 고정 |
| PDFBox / POI | 3.0.8 / 6.0.1, `backend/build.gradle`. 로컬 PDF/DOCX 텍스트 추출용. 사용자 승인 후 도입 |
| Tesseract CLI | 5.5.6, 고정 커밋 `fd17c671c51d6f752f5497345b8cd789297042a6`. 실행 파일 `/opt/applytrack/ocr/bin/tesseract`. 사용자 승인 후 기존 backend 이미지에 도입 |
| tessdata_fast | kor+eng, 고정 커밋 `87416418657359cb625c412a48b6e1d6d41c29bd`. 모델 `/opt/applytrack/ocr/share/tessdata/{kor,eng}.traineddata` |
| OCR 실행 플래그 | `-l kor+eng --oem 1 --psm 6`. 이미지 `OMP_THREAD_LIMIT=1`, `TESSDATA_PREFIX=/opt/applytrack/ocr/share/tessdata` |
| OCR 한도 | 입력 10MiB, 긴 변 6000px, 1200만 화소, 출력 100000 UTF-16자, 최대 30초, 동시 프로세스 1개 |

프론트 의존성은 `package-lock.json`과 `npm ci`로 설치한다. 이미지/의존성 버전 갱신은 변경 후 검증하며 `latest`를 실행 기준으로 사용하지 않는다. 로컬 문서 추출 라이브러리는 PDFBox 3.0.8과 POI 6.0.1이며, 반복 외부 API 과금이나 개인 파일 외부 전송이 필요 없다. 캡처 OCR은 기존 backend 컨테이너 안의 Tesseract 5.5.6과 고정 kor+eng 모델을 사용한다. 소스·모델·라이선스 SHA256은 `backend/docker/ocr/artifacts.manifest`에 고정한다. Compose 서비스는 기존 `backend`/`frontend`/`db`이고, Gradle/npm 캐시 볼륨도 유지한다. 메일 외부 API와 AI 제공자는 아직 선택하지 않았다.

ESLint는 지원 중인 10 계열과 공식 Next.js 플러그인·TypeScript ESLint를 조합한다. `eslint-config-next`의 일부 부속 플러그인이 ESLint 10을 peer 범위에 포함하지 않아 해당 묶음 설정을 그대로 사용하지 않았다. 강제 설치 옵션은 사용하지 않는다. React Hooks·접근성 전용 추가 플러그인은 현재 검사 범위에 포함하지 않으며 화면 기능 도입 시 지원 범위를 확인한다.

## 2. 실행

전형과 일정/할 일의 브라우저 회귀는 프론트 실행 후 `node scripts/check-progress-browser.mjs`, `node scripts/check-planning-browser.mjs`로 개별 실행한다. 기존 Node24/Chrome을 재사용하며 각14조건을 검사한다. `--help`, localhost만 허용하는 `--url`, `--browser`를 지원한다. 업무 API는 합성으로 가로채고 실제 Google/DB/메일·AI는 호출하지 않는다. 전용 Chrome/프로필을 종료 시 정리하며 새 설치/실행 환경은 필요 없다. 전체 검사별 범위와 실제 연결 미완료 항목은 [시연 검증 범위](demo-validation.md)를 따른다.

제출 확인·제출본 연결/열람은 프론트 실행 후 `node scripts/check-submission-browser.mjs`로 브라우저 회귀를 확인한다. 기존 Node24/Chrome을 사용하고 `--help`, localhost만 허용하는 `--url`, `--browser`를 지원한다. 고정 한국 시각과 합성 API로16조건을 검사하며 모든 업무 요청을 가로챈다. 다운로드는 링크만 검사한다. 실제 Google/DB/파일 전송·사이트 제출·AI 호출은 없고, 전용 Chrome/프로필은 종료 시 정리한다. 기존 컨테이너 방식과 의존성을 유지한다.

문항부터 자기소개서 확정·복사의 브라우저 회귀는 프론트 실행 후 `node scripts/check-letter-workflow-browser.mjs`로 확인한다. 기존 Node24/Chrome과 전용 프로필 정리 도구를 사용하며 `--help`, localhost만 허용하는 `--url`, `--browser`를 지원한다. 기본 합성 지원 ID의 준비 화면에서 시작해19조건을 검사한다. API와 클립보드를 가로채므로 실제 로그인/DB 쓰기/OS 클립보드/외부 AI 요청은 없다. Chrome이 취소했다고 입증한 GET/HEAD만 취소로 구분하고 변경 요청 오류는 실패로 집계한다. 제품 코드·의존성 설치나 실행 환경 변경은 필요 없다.

지원 목록의 브라우저 회귀는 프론트 실행 후 `node scripts/check-application-list-browser.mjs`로 확인한다(기존 Node24/Chrome 사용). `--help`, `--url http://127.0.0.1:3000/applications`, `--browser <Chrome 경로>`를 지원하고 localhost만 허용한다. API는 모두 합성 응답으로 가로채므로 백엔드·Google 로그인·키가 필요 없다. 한국 시각을 고정한 마감 색/문구·필터·페이지·오류/재시도20조건 검사이며 실제 서버 정렬이나 로그인 검증은 아니다. 전용 Chrome/프로필은 종료 시 정리한다. 기존 컨테이너 실행 방식을 유지하며 새로운 도구를 설치하지 않는다.

Docker Desktop을 실행하고 Linux 엔진이 준비됐는지 확인한다.

```powershell
docker info --format '{{.OSType}}'
```

최초 한 번 `.env.example`을 `.env`로 복사하고 로컬 DB 비밀번호를 바꾼다. 기존 `.env`가 있으면 덮어쓰지 않는다. `.env`는 Git에서 제외한다.

```powershell
Copy-Item .env.example .env
docker compose up --build -d --wait --wait-timeout 600
```

첫 실행은 이미지·Gradle·npm 의존성 다운로드로 시간이 걸릴 수 있다. 주소는 기본값 기준이다.

- 화면: `http://localhost:3000`
- 화면에서 확인하는 연결 상태: `http://localhost:3000/api/health`
- 백엔드·DB 준비 상태: `http://localhost:8080/actuator/health/readiness`

포트는 `127.0.0.1`에만 바인딩한다. DB는 호스트에 포트를 열지 않고 백엔드가 Compose 서비스명 `db:5432`로 연결한다. 호스트에 이미 실행 중인 PostgreSQL을 사용하거나 중지하지 않는다. DB가 필요하면 이 프로젝트의 컨테이너 안에서 접근한다.

```powershell
docker compose exec db psql -U applytrack -d applytrack
```

DB 사용자/이름·호스트 포트는 `.env`에서 바꿀 수 있다. DB 볼륨을 만든 뒤 비밀번호·DB 이름만 수정하면 기존 DB에 자동 반영되지 않는다. 데이터가 있는 볼륨을 삭제해 해결하지 말고 해당 DB의 변경 절차를 따른다.

## 3. 수정·검증

소스는 각각 `/workspace`에 연결한다. 프론트는 개발 서버가 변경을 감지하며, 백엔드는 수정 후 재시작하면 Wrapper가 다시 컴파일한다. 백엔드 자동 재시작용 별도 도구는 아직 추가하지 않았다.

```powershell
docker compose stop backend frontend
docker compose up -d --wait db
docker compose run --rm --no-deps backend sh ./gradlew test bootJar --no-daemon
docker compose up -d --wait --wait-timeout 600 backend frontend
docker compose exec frontend npm run lint
docker compose exec -e NEXT_DIST_DIR=.next-build frontend npm run typecheck
docker compose exec -e NEXT_DIST_DIR=.next-build frontend npm run build
./scripts/check-foundation.ps1
```

백엔드 검사는 서비스 worker를 중단한 뒤 일회성 컨테이너에서 실행한다. 같은 DB의 실행 중 서비스가 테스트용 추출 작업을 먼저 claim하지 않게 하며, 테스트 worker는 검사에서 명시적으로 호출한다. 일회성 검사에도 backend의 내장 init 설정이 적용된다.

빌드 산출물 `.next-build`는 개발 서버의 `.next`와 분리한다. 포트를 바꾼 경우 확인 스크립트에 `-FrontendPort`, `-BackendPort`를 전달한다. 백엔드 통합 테스트는 Compose에 주입한 실제 PostgreSQL 연결을 사용하며 계정·지원·문서·문항 준비·기본 문서 선택·직접 작성 초안 저장/조회를 포함한다. V1~V15는 Flyway로 적용하고 `ddl-auto=validate`를 사용한다. 일정·할 일 계약은 V13으로 `application_schedule`/`review_task`를 추가하며 기존 V1~V12는 수정하지 않는다. V13 스키마를 적용하고 실행 검증했다. 로컬 문서 추출은 V14로 `content_extraction`을 추가하고 기존 V1~V13은 수정하지 않는다. V14 적용·제약/기존 이력 보존과 추출 통합 검증을 통과했다. 캡처 OCR은 V15로 같은 테이블에 출처 XOR·정확한 캡처 FK·종류별 재시도를 확장하며 기존 V1~V14는 수정하지 않는다. 독립 스키마의 V14→V15 보존/제약 확인과 롤백은 통과했다. 현재 최종 전체 검사와 실행 검증은 [판독 이력 검증 기록](capture-history-validation.md) 및 인수인계를 따른다. 실제 로그인 브라우저 조작은 미검증이다. 확정·fork·제출본 확정본 연결도 실제 PG/보안 필터 통합 테스트에서 검증한다. 지원 목록의 마감 정렬·필터는 [지원 목록 계약](application-list-contract.md)을 따르며 기존 V1~V11을 재사용한다. 전역 정렬 뒤 페이지·개수 일치, 한국 시간 마감 경계, 화면 URL/쿼리·프록시 허용 목록 검증을 통과했으며 상세 결과는 인수인계를 따른다. 지원 내용 수정·휴지통·복구는 [지원 내용 수정·휴지통·복구 계약](application-management-contract.md)을 따르며 기존 V1~V11의 `revision`/`trashed_at`을 재사용하고 새 마이그레이션은 없다. 백엔드·프론트를 구현·통합하고 실행 검증했다. 실제 로그인 브라우저 조작은 미검증이다. 전형 단계·결과 직접 기록은 [전형 단계·결과 직접 기록 계약](application-progress-contract.md)과 V12를 따른다. V12는 기존 `job_application`에 전체 상태 컬럼을 추가하고 `application_stage`를 새로 두며, 기존 V11 지원·서류·초안을 유지한다. 백엔드·프론트를 구현·통합하고 실행 검증했다. 상세 결과는 인수인계를 따른다. 일정·할 일 직접 관리는 [일정·할 일 직접 관리 계약](schedules-tasks-contract.md)과 V13을 따른다. 현재 계약·V13 스키마·다가오는 일정 5개·지원별 planning 화면을 구현·통합하고 실행 검증했다. 상세 검증 결과는 인수인계를 따른다. 실제 로그인 브라우저 조작은 미검증이다.

백엔드는 기동 시 빌드한 JAR을 컨테이너 내부 `/tmp/apply-track-runtime.jar`로 복사해 실행한다. 검증의 bootJar가 공유 workspace 산출물을 다시 써도 실행 중인 Boot loader가 읽는 파일은 바뀌지 않는다. 소스 변경 반영은 백엔드를 재기동한다. 임시 JAR은 제품 업로드 파일/DB 볼륨과 별개다.

지원 도메인 규칙만 검사하려면 DB 없이 다음 명령을 사용할 수 있다. 이 검사는 위 Spring/DB 통합 테스트를 포함하지 않는다.

```powershell
docker compose run --rm --no-deps backend sh ./gradlew test --tests 'com.applytrack.applications.domain.*' bootJar --no-daemon
```

프론트 패키지 변경 후에는 lockfile도 갱신하고 이미지를 다시 빌드한다. 서비스 시작 시 `npm ci`를 실행하여 재사용 중인 의존성 볼륨도 lockfile에 맞춘다.

공고 응답과 프록시 회귀 테스트는 새 테스트 라이브러리 없이 Node 내장 테스트로 실행한다. `react-server` 조건은 서버 전용 모듈을 검증할 때 필요하다.

```powershell
docker compose exec -T frontend sh -c 'node --experimental-strip-types --conditions=react-server --test tests/*.test.mjs'
```

```powershell
docker compose up --build -d --wait --wait-timeout 600
docker compose ps
docker compose logs --tail 80 backend frontend
```

외부 시스템 실패를 성공으로 숨기지 않도록 `/api/health`는 백엔드 또는 DB가 준비되지 않았을 때 503을 반환한다. 화면에서도 연결 불가 상태를 표시한다. 상세 내부 주소·비밀번호·오류 스택을 API 응답으로 반환하지 않는다.

## 외부 키 없이 개발하기 (2026-12-20)

`.env.example`의 `SARAMIN_ACCESS_KEY`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`은 비워 둘 수 있다. 실제 값은 Git에서 제외된 로컬 `.env`로만 공급한다. 키가 없는 사람인 조회는 성공으로 위장하지 않고 설정 미완료 안내를 반환한다. 화면에서 공고 정보를 직접 입력할 수 있고 지원 건·문서 저장은 로그인 후 가능하다.

Google 로그인은 두 설정값이 모두 있을 때 활성화한다. 로컬 콜백 기본값은 `http://localhost:8080/login/oauth2/code/google`, 로그인 완료 목적지는 `FRONTEND_URL`의 `/applications/new`다. Google 설정이 없는 상태의 서버 기동과 보안 처리는 검증할 수 있지만 실제 로그인 성공 검증을 대신하지 않는다.

발급/로컬 설정과 실제 검증 절차는 [Google 로그인 연결](google-login-local.md)에 정리했다. 설정 후 `./scripts/check-google-login.ps1`로 준비 상태를 확인한다. 반환코드2는 아직 설정이 없다는 뜻이며 실제 로그인 실패나 테스트 통과로 취급하지 않는다.

`BACKEND_URL`은 프론트 서버가 접근하는 내부 주소이고 `BACKEND_PUBLIC_URL`은 브라우저에서 로그인할 백엔드 주소다. Compose 기본값은 각각 `http://backend:8080`, `http://localhost:8080`이다. `FRONTEND_URL`은 로그인 후 이동과 프록시 POST 출처 검사에 사용하는 신뢰된 공개 프론트 주소이며 기본값은 `http://localhost:3000`이다. 컨테이너 내부 요청 URL로 브라우저 출처를 추측하지 않는다. 포트를 바꾸면 `.env`의 공개 주소와 Google 등록 redirect URI도 맞춘다. `SESSION_COOKIE_SECURE=false`는 로컬 HTTP용이며 HTTPS 배포에서는 true로 변경한다.

병렬 작업 폴더는 `.env`가 자동 복사되지 않는다. 비밀값을 복제하지 않고 다음처럼 공통 로컬 env 파일을 읽되 프로젝트 이름·볼륨을 분리한다. 전체 서비스는 동시에 띄우지 않고 무상태 일회성 검증부터 순서를 조율한다.

```powershell
docker compose --env-file H:/apply-track/.env -p apply-track-saramin run --rm --no-deps backend sh ./gradlew test --tests 'com.applytrack.jobextraction.*' bootJar --no-daemon
```

## 4. 중지와 데이터

개발이 끝나면 이 프로젝트의 컨테이너를 중지한다.

```powershell
docker compose stop
```

기본 재시작 정책을 추가하지 않았으므로 항상 켜 두는 구성은 아니다. 컨테이너를 중지해도 Docker Desktop/Linux 실행 환경은 남을 수 있어 필요하면 Docker Desktop도 종료한다. OS 자동 시작 설정은 변경하지 않았다.

PostgreSQL은 `postgres-data` 볼륨을 사용하며, 컨테이너 재생성 후에도 같은 볼륨에 데이터를 유지한다. Gradle/npm 캐시와 프론트 의존성도 프로젝트별 볼륨에 저장한다. `docker compose down -v`는 DB 데이터를 지우므로 일반 중지·재시작 절차에 사용하지 않는다.

프로젝트 이름은 기본 `apply-track`이다. 병렬 worktree에서는 `.env`의 `COMPOSE_PROJECT_NAME`과 호스트 포트를 각각 다르게 설정하여 DB·캐시 볼륨과 포트가 충돌하지 않게 한다. 모든 명령은 해당 worktree의 루트에서 실행한다.

현재 설정은 개발용이다. 인증/내부 계정 연결·공고 등록/조회·PDF/DOCX 문서 버전/제출본·PNG/JPEG 캡처·문항 직접 입력/확인·기본 문서 특정 버전 선택·직접 작성 초안 중간 저장을 포함한다. 실제 Google·사람인 연결은 로컬 외부 설정이 필요하다. 로컬 문서 텍스트 추출을 구현·통합하고 실행 검증했다. 캡처 OCR 첫 흐름은 기존 backend 이미지의 Tesseract로 원문을 읽고, 사용자가 고친 글을 로컬 문항 초안에 넣은 뒤 기존 PUT으로 저장한다. AI 생성·Gmail·운영 배포는 후속이다. 자기소개서 확정·fork·복사와 제출본의 확정본 연결은 [확정 계약](letter-confirmation-contract.md)과 V11을 따르며, letters 백엔드와 프론트를 구현·통합했다. 실행 검증 범위는 인수인계를 따른다. 지원 목록의 마감 정렬·필터는 [지원 목록 계약](application-list-contract.md)을 따른다. `/applications` 기본 화면은 준비 중·마감 가까운 순이고, API 생략 기본값은 기존 호환을 위해 전체·최신순이다. 마감 판정은 한국 시간이며 지난 날짜/시각·상시 채용·마감일 미확인을 구분한다. 백엔드·프론트 통합과 실행 검증을 완료했다. 실제 로그인 브라우저 조작은 미검증이다. 지원 내용 수정·휴지통·복구는 [지원 내용 수정·휴지통·복구 계약](application-management-contract.md)을 따르며 기존 `revision`/`trashed_at`을 재사용한다. 수정·휴지통·복구는 제출 당시 공고·초안/확정본 입력·제출 파일을 유지하고, 영구 삭제·자동 비우기·제출일 정정은 포함하지 않는다. 백엔드·프론트를 구현·통합하고 실행 검증했다. 실제 로그인 브라우저 조작은 미검증이다. 전형 단계·결과 직접 기록은 [전형 단계·결과 직접 기록 계약](application-progress-contract.md)과 V12를 따른다. 개별 전형 결과 `UNKNOWN`/`PASSED`/`FAILED`와 전체 상태 `IN_PROGRESS`/`FINAL_PASSED`/`FINAL_FAILED`/`WITHDRAWN`은 독립이며, 실제 새 기록은 지원 완료 후에만 허용한다. 전형 revision과 전체 상태 revision을 각각 검사하고 지원 제출 revision은 유지한다. 제거는 숨김이며 같은 등록 키 재시도로 다시 살리지 않는다. progress/stages JSON 중계는 1MiB다. 백엔드·프론트를 구현·통합하고 실행 검증했다. 상세 결과는 인수인계를 따른다. 일정·할 일 직접 관리는 [일정·할 일 직접 관리 계약](schedules-tasks-contract.md)과 V13을 따른다. 일정은 같은 지원의 선택적 전형에, 할 일은 지원에 연결한다. 조회는 준비 중·지원 완료 모두 허용하고, 할 일 변경도 둘 다 허용한다. 일정의 새 변경은 지원 완료에서만 허용한다. 저장은 UTC 마이크로초, 화면은 한국 시간이다. schedules/tasks/upcoming JSON 중계는 1MiB다. 현재 계약·V13 스키마·다가오는 일정 5개·지원별 `/applications/{id}/planning` 화면을 구현·통합하고 실행 검증했다. 상세 검증 결과는 인수인계를 따른다. 실제 로그인 브라우저 조작은 미검증이다. 로컬 문서 텍스트 추출은 [로컬 문서 추출 구현 계약](local-document-extraction-contract.md)과 V14를 따른다. 캡처 OCR 첫 흐름은 [캡처 OCR 첫 구현 계약](capture-ocr-contract.md)과 V15를 따른다. AI 생성·Gmail·고급 편집기·채용 사이트 자동 제출은 후속이다. 선택 JSON 중계는1MiB, 초안 JSON 중계는8MiB이며 다른 경로의 기존 제한은 유지한다. 백엔드는 기동 JAR을 `/tmp/apply-track-runtime.jar`로 복사해 실행하는 기존 격리를 유지한다. 이전 선택·초안 확장은 백엔드160건/bootJar, 프론트75건/lint/typecheck/build, HTTP90조건과 health/HTML 검사를 통과했다. 이 수치는 당시 결과이며 확정 확장의 최신 검증을 대신하지 않는다. 실제 Google·브라우저 검증은 미실행이며 자세한 결과는 [인수인계](project-context.md)에 기록한다. 이전 문항 준비 단계의 백엔드129건·프론트55건은 당시 결과다.

## 5. 비공개 파일 보관

지원 수정·휴지통·복구의 경로/CSRF/Origin/쿼리·크기 검사는 `py -3 scripts/check-application-management-http.py`로30조건을 확인한다. 실제 PostgreSQL의 수정/충돌/원래 지문·스냅샷 보존과 복구는 ApplicationManagementPersistenceTests, 파일/확정본/제출 참조 보존은 SourceLetterWorkflowHttpTests에서 검증한다. 이번 전체 검사는 백엔드221건/bootJar, 프론트112건(보완 관련11건 재검사)/lint/typecheck/build, HTTP157조건/health/HTML을 통과했다. 실제 로그인 브라우저 조작은 별도 미검증이다. 전형·전체 결과의 경로/CSRF/Origin/쿼리·크기 검사와 실제 PG의 개별/전체 revision 분리, 같은 면접 반복, 요청 키/동시성/숨김 재시도, V11→V12 보존·FK/CHECK 검증은 인수인계의 실행 결과를 따른다.

일정·할 일의 경로/CSRF/Origin/쿼리·크기는 `py -3 scripts/check-planning-http.py`의60조건을 통과했다. 전체 백엔드250건/bootJar, 프론트153건/lint/typecheck/build, 기존 경로를 포함한 HTTP249조건과 health/HTML을 통과했다. 실제 PG에서 소유/동일부모·준비 중 권한·단계 숨김 후 일정 유지·시간/완료와 결과 독립·재시도/동시성·revision·DB 페이지·upcoming 경계 및 제출 보존/휴지통 복구를 확인했다. 독립 임시 스키마의 V12→V13 기존 행 보존/제약 검사를 통과했고 롤백했다. 기본 DB Flyway1~13 success와 관련16개 테이블 fixture0을 확인했다. 이 수치는 일정·할 일 단계의 당시 결과이며 추출 기능 통과로 재사용하지 않는다. 실제 로그인 브라우저·외부 API·AI/Gmail은 미검증/후속이다.

로컬 문서 추출의 기본값은 `applytrack.extraction.enabled=true`, `applytrack.extraction.polling-enabled=true`다. 워커는 기존 backend 프로세스 1개에서 1초 간격으로 poll하고, 파서는 한 번에 1개만 실행한다. lease는 60초, 같은 작업 claim은 최대 3회다. 파서 제한은 PDF 100쪽·추출문 100000 UTF-16자, DOCX 해제 40MiB·1000 entries, 입력 10MiB다. 이 한도는 전체 힙 상한이 아니며, 30초는 소프트 예산이지 파서를 강제 종료하지 않는다. 테스트는 `applytrack.extraction.polling-enabled=false`로 자동 poll만 끄고 `worker.runOnce()`를 직접 호출한다. `application.properties`는 PDFBox/POI/XMLBeans 로그를 OFF로 둔다. 추출 경로의 미인증/CSRF/Origin/쿼리·크기 검사는 `py -3 scripts/check-extraction-http.py`로 실행해 새 경로33조건을 통과했다. 기존 기능을 포함한 HTTP282조건과 health/HTML도 통과했다. 백엔드 전체279건/bootJar, 프론트168건/lint/typecheck/build, V14 적용·독립 보존/제약과 실제 파서·파일 결합 검증을 통과했다. Gradle 테스트는 캐시된 Spring 컨텍스트가 작업·DB 연결을 공유하므로 자동 폴링을 끄고 pool 최대4/minimum-idle0을 적용하며 워커를 직접 실행한다. 운영 연결 풀은 변경하지 않았다.

캡처 OCR의 기본값은 `applytrack.ocr.enabled=true`다. 실행 파일 기본 경로는 `/opt/applytrack/ocr/bin/tesseract`, 모델 경로는 `/opt/applytrack/ocr/share/tessdata`다. 가용성은 설정과 CLI 버전 5.5.6, kor/eng 모델, 실제 어댑터 연결로 판단한다. 일반 계약 테스트는 `backend/build.gradle`에서 `applytrack.ocr.enabled=false`로 두고 가짜 OCR 제공자를 쓸 수 있다. 이 경로는 실제 native OCR이 아니다. 실제 판독 흐름은 `CaptureOcrNativeFlowTests`가 `applytrack.ocr.enabled=true`와 실제 `LocalCaptureOcrProvider`를 요구하며, 실제 엔진과 실제 이미지가 필요하다. 가짜 CLI/스텁 통과를 실제 OCR 성공으로 쓰지 않는다.

```powershell
docker compose exec backend sh ./gradlew test --tests 'com.applytrack.extraction.adapter.CaptureOcrNativeFlowTests' --no-daemon
```

캡처 OCR 경로의 미인증/CSRF/Origin/쿼리·크기 검사는 `py -3 scripts/check-capture-ocr-http.py`로 실행한다. 이 HTTP 검사와 새 브라우저 조작은 아직 통과 기록이 없다. 프론트 179건/lint/typecheck/build는 통과했다. 가짜 CLI 어댑터 11건은 최신 가용성 캐시 변경 전에 통과했다. 백엔드 집중 실제 native와 전체 테스트는 진행 중/대기이며 통과 건수를 적지 않는다.

지원 목록의 조건/경로 검사는 `py -3 scripts/check-application-list-http.py`로 실행한다. 잘못된 URL 안내·중복/빈/잘못된 쿼리·허용 목록과 미인증 처리를26조건으로 확인하며 로그인하거나 업무 데이터를 쓰지 않는다. 실제 PG의 상태/마감 필터·전역 정렬·페이지·개수는 ApplicationListPersistenceTests/ApplicationListHttpTests가 검증한다. 목록 확장 전체 결과는 백엔드197건/bootJar, 프론트96건/lint/typecheck/build, HTTP127조건/health/HTML 통과이며 실제 로그인 브라우저 조작은 미검증이다.

`document-files` 볼륨을 백엔드의 `/var/lib/apply-track/files`에 연결한다. 원본 파일명 대신 서버 UUID를 저장 경로에 사용하며 웹 공개 정적 경로로 제공하지 않는다. 다운로드는 로그인한 소유자의 READY 파일만 attachment로 반환한다. DB에는 메타데이터와 버전/제출 참조만 보관한다. PostgreSQL과 파일 볼륨을 함께 유지해야 제출 서류를 복원할 수 있다.

PDF·DOCX 기본 문서와 PNG·JPG/JPEG 캡처를 파일당10MiB까지 허용한다. 기본 서류/캡처 목록에서 제거하면 숨김으로 처리하고 기존 파일과 제출본은 유지한다. 이미지는 헤더·종료 표식·디코딩 전 해상도/화소 제한·실제 디코딩을 검사한다. 자동 만료/영구 삭제·백업·강제 종료 후 UPLOADING/미참조 파일 자동 정리는 아직 없다. 저장/DB 커밋 응답이 불명확하면 파일을 보존하고 확인 가능한 재시도로 처리한다. 파일 검증은 문서 전체 내용 해석·문항 판독·악성코드 검사를 의미하지 않는다. 로컬 텍스트 추출은 별도 작업이며, 파일 READY만으로 추출 성공을 표시하지 않는다.

실행 중인 로컬 서비스의 미인증/CSRF/경로·업로드 중계 검사는 Python 표준 라이브러리만 사용한다. 합성 multipart는 미인증 상태로 보내므로 파일을 저장하지 않는다.

```powershell
py -3 scripts/check-document-http.py
```

로그인한 파일 업로드→문서 등록→제출본 연결→원본 교체/숨김 후 옛 파일 다운로드는 `DocumentWorkflowHttpTests`에서 실제 PostgreSQL·전용 임시 파일 저장소와 테스트용 검증 principal로 확인한다. 실제 Google 브라우저 로그인 검증을 대신하지 않는다.

문항 준비의 경로/PUT/Origin/CSRF 검사는 `py -3 scripts/check-preparation-http.py`로 실행한다. 기본 접속 주소는 Windows localhost의 IPv6 재시도 지연을 피하는 `http://127.0.0.1:3000`이며 Origin은 신뢰된 `http://localhost:3000`을 사용한다. 변경한 경우 `--frontend-url`, `--origin`을 지정한다. 실제 이미지 업로드→캡처 연결→문항 저장→숨김 후 원본 보존은 `PreparationWorkflowHttpTests`로 확인한다. 캡처 OCR 첫 흐름의 준비 화면은 활성 캡처만 보여 주며, 목록에서 제거한 캡처의 읽기 기록은 현재 UI에서 다시 찾지 못한다.

기본 문서 선택·직접 작성 초안의 미인증/CSRF/경로·크기 중계 검사는 `py -3 scripts/check-letter-http.py`로 실행한다. 접속 주소와 Origin 기본값은 준비 검사와 같다. 이 스크립트는 로그인하거나 지원 데이터를 쓰지 않는다. 확정·fork 경로의 미인증/CSRF/Origin/크기 중계 검사도 같은 스크립트에 포함하며, 확정 확장 후 총35조건을 통과했다. 로그인한 선택 저장→초안 생성→답변 중간 저장과 숨긴 선택 유지·고정 입력 보존은 결합 HTTP 테스트로 확인한다. 확정→fork→지원 완료→확정본 제출 연결의 결합 검증도 통과했다. 실제 Google 브라우저 로그인 검증을 대신하지 않는다. 확정·복사는 지원 상태를 유지하며 채용 사이트 제출은 사용자가 직접 수행한다.
