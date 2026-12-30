# Google 계정 로그인 계약

작성: 2026-12-19, 갱신: 2026-12-20. 서비스 로그인은 Google 계정으로 확정했다. 조건부 OIDC·세션 보안과 내부 UUID 영속 연결을 구현했으며 실제 Google 연결 검증은 남아 있다. 아래는 [API 계약](api-contract.md)의 소유권 구현과 후속 검증 기준이다.

## 구현된 기반과 남은 범위

- `auth/adapter/web/AuthenticationConfiguration`이 자격 증명 두 값이 모두 있을 때만 Google OIDC 로그인을 활성화한다. 미설정으로 앱이 실패하거나 임시 사용자로 로그인하지 않는다. `openid email profile`만 요청하고 Gmail 권한은 요청하지 않는다.
- `/api/auth/status`, `/api/auth/csrf`, `/api/auth/session`, POST `/api/auth/logout`을 제공한다. 세션 응답은 표시 이름과 내부 userId를 포함하며 Google sub·토큰·이메일을 소유자 UUID로 대신 사용하지 않는다. 세션 쿠키는 HttpOnly/SameSite=Lax, 기본 수명 30분이다. Secure는 HTTPS 배포에서 활성화한다.
- 공개 준비 상태와 인증 준비 경로, 공고 메타데이터 추출 경로 외 요청은 인증을 요구한다. 공고 추출 POST도 CSRF 검사를 받으며 로그아웃도 유효 CSRF가 필요하다. API 인증 실패는 401을 반환한다.
- MockMvc 보안4건과 실제 PostgreSQL 동시 계정 연결1건을 검증했다. 설정 유무·표준 Google redirect/Gmail 범위 제외·미인증·CSRF·로그아웃·신뢰된 연결 principal을 확인했다. 실제 Google callback/token 교환/브라우저 로그인 성공은 미검증이다.
- 표준 OidcUserService의 결과를 내부 UUID와 함께 `LinkedOidcUser`로 연결하고 `CurrentUser`가 이를 유스케이스에 제공한다. `app_user`와 `(provider,subject)` 유일 키가 있는 `external_identity`를 사용하며 동시 첫 로그인 시 임시 후보 사용자를 정리한다. 별도 READ COMMITTED 트랜잭션을 사용한다. 지원 API는 이 내부 소유자를 사용하고 클라이언트 ownerId를 신뢰하지 않는다. 테스트 principal 주입은 테스트 코드에만 있다.

## 1. 로그인과 Gmail 연결

- Google 로그인은 이용자를 식별하고 서비스 세션을 만든다. Gmail 메일을 읽는 동의는 별도 연결 흐름으로 제공한다. 로그인만으로 메일 수집 권한을 얻었다고 처리하지 않는다.
- 로그인 요청은 `openid`, `email`, 필요한 기본 프로필 범위로 한정하고 Gmail 권한을 함께 요구하지 않는다.
- 인증 처리는 Spring Security OAuth2 Login/OIDC의 검증된 기능을 사용한다. 자체 토큰 검증·교환 프로토콜을 만들지 않는다. 근거: [Google OIDC](https://developers.google.com/identity/openid-connect/openid-connect), [Spring Security Google 로그인](https://docs.spring.io/spring-security/reference/servlet/oauth2/login/core.html).

## 2. 소유권 연결

1. 사용자가 Google 로그인으로 이동한다.
2. 인증 어댑터가 Google 응답을 프레임워크로 검증한다. 취소·실패는 인증된 세션을 만들지 않는다.
3. 검증한 외부 계정 식별을 내부 이용자 UUID와 연결한다. 동일 외부 계정은 재로그인 후에도 같은 내부 이용자로 연결한다. 이메일 문자열을 변경 불가능한 계정 키로 사용하지 않는다.
4. 지원 저장·조회 유스케이스에는 서버에서 확인한 내부 이용자 UUID를 전달한다. 요청의 `ownerId`나 검증하지 않은 헤더로 소유자를 지정하지 않는다.

도메인은 Google SDK·OIDC 토큰·HTTP 세션 타입에 의존하지 않는다. 외부 응답 검증은 인증 어댑터, 계정 연결 업무는 애플리케이션, 계정 식별의 유일성과 지원 소유자 FK는 영속성 어댑터/스키마에서 보장한다. 동시 첫 로그인에도 내부 이용자가 중복 생성되지 않아야 한다.

## 3. 세션과 요청 경계 기본안

- 단일 백엔드에 서버 세션을 두고 브라우저는 HttpOnly 쿠키로 연결하는 안으로 설계한다. 독립 JWT 발급·리프레시·Redis는 초기 요구에 포함하지 않는다.
- 로그인 후에도 백엔드가 각 요청의 인증·소유권을 검사한다. 프론트 라우팅만으로 인가하지 않는다. 상태 변경 요청에는 세션 쿠키에 맞는 CSRF 방어를 적용한다.
- 프론트/백엔드 요청 전달과 callback의 외부 주소를 명확히 정한다. 로컬/운영 redirect URI를 각각 등록하며, 사용자 입력의 임의 URL로 로그인 완료 후 이동하지 않는다.
- 로그아웃은 서비스 세션 종료다. Gmail 연결 해제·지원 정보 삭제·Google 계정 삭제와 구분한다. 세션 수명과 구체적인 쿠키/프록시 설정은 코드 구성 시 기록한다.

## 4. 설정·검증 전제

로컬 발급·환경변수·실제 브라우저 확인 순서는 [Google 로그인 로컬 연결](google-login-local.md)을 따른다. `scripts/check-google-login.ps1`은 준비 검사용이며 실제 OAuth 성공 검증을 대신하지 않는다.

실제 Google 로그인에는 OAuth 웹 클라이언트와 정확한 redirect URI 등록이 필요하다. Client ID·Client Secret은 로컬 비밀 설정에 공급하고 비밀번호·원문 토큰·비밀값을 채팅이나 Git에 넣지 않는다. 이 문서 작성으로 Google Cloud 프로젝트·클라이언트·과금 자원을 생성하지 않았다.

미인증·CSRF·로그아웃·동일 계정 재연결·동시 계정 생성·다른 이용자의 지원 접근을 테스트했다. 테스트용 신뢰된 principal 주입은 실제 Google 브라우저 로그인 성공과 다르다. Google 설정 후 실제 인증 성공/취소/실패와 세션 연결을 추가 검증한다.

## Gmail 임시 연결 동의

기존 Google 로그인은 변경하지 않는다. 지원 목록의 Gmail 연결 화면(`/gmail`)은 별도 동의를 받는다. 기본값은 비활성이다. 연결을 시험할 때만 기존 웹 클라이언트에 `http://localhost:8080/api/gmail/callback`을 승인된 리디렉션 URI로 추가하고 기존 로그인 URI는 유지한다. Google 프로젝트에서 Gmail API와 동의 화면, 테스트 사용자, [읽기 전용 범위](https://developers.google.com/workspace/gmail/api/auth/scopes)를 확인한다. [Google 웹 서버 OAuth 안내](https://developers.google.com/identity/protocols/oauth2/web-server)에 따라 등록 주소와 실제 콜백을 일치시킨다.

기존 로그인 자격 증명을 사용한다. 로컬 .env에서 GMAIL_CONSENT_ENABLED=true를 설정하고 필요하면 GMAIL_REDIRECT_URI를 변경한 뒤 `docker compose up -d --no-deps --wait --wait-timeout 600 backend`로 적용한다. 실계정 연동 없이도 모의 메일함은 독립적으로 사용할 수 있다.

- 로그인 후 GET /api/gmail/status에서 설정 가능 여부와 연결 상태를 확인한다. 주소창 결과만으로 성공을 표시하지 않는다.
- Origin과 CSRF를 확인한 POST /api/gmail/connect에서 Google 동의 URL을 발급한다. 5분 유효한 일회성 state, 서비스 사용자, 세션, PKCE를 묶는다. 다시 시도하면 이전 요청은 무효다.
- 직접 백엔드로 돌아오는 GET /api/gmail/callback은 고정된 화면으로만 복귀한다. 취소·실패 시 재시도할 수 있다. 서버는 읽기 전용 액세스 토큰을 메모리에만 임시 보관하고 만료 시 정리한다.
- POST /api/gmail/disconnect로 이 서비스의 임시 연결과 진행 중인 동의를 제거한다. Google 계정에서 승인 자체를 철회하는 기능은 별도다. 서버 재시작 시 임시 연결은 사라진다.
- 연결 후 사용자가 채용 메일 확인을 누르거나 자동 확인을 켜면 제목과 미리보기 문구를 조회한다. 접근 권한 자동 갱신과 장기 저장은 지원하지 않는다. 자동 확인은 연결마다 기본 꺼짐이며 유효한 임시 연결에서만 동작한다. 실제 동의는 읽기 권한이 전체 메일에 적용된다는 점을 확인하고 진행한다.

## 임시 연결 만료와 재연결

Gmail 설정은 서버의 만료 예정 시각을 한국 시간으로 보여 준다. 남은 시간이 10분 이하이면 안내를 표시한다. 화면이 열린 동안 연결이 끝나면 자동 확인과 임시 목록이 사라지고, 저장한 전형 기록은 유지된다. 직접 연결을 해제한 경우에는 만료 경고를 표시하지 않는다. 재연결 후에도 자동 확인은 기본 꺼짐이다. 서버 재시작이나 페이지 재방문으로 이전 상태가 없는 경우에는 일반 연결 버튼이 표시된다.

## 장기 연결 검토 (2026-12-31)

현재는 임시 연결을 유지한다. 장기 연결용 권한 요청과 갱신 토큰 저장은 도입하지 않았다.

- [Google 웹 서버 OAuth 안내](https://developers.google.com/identity/protocols/oauth2/web-server)에 따르면 사용자 부재 중 자동 갱신에는 offline 접근과 갱신 토큰이 필요하다. 기존 동의에 갱신 토큰이 없을 수 있으므로 사용자가 별도로 선택한 경우에만 재동의 절차를 제공한다. 메일 읽기 범위는 그대로 유지한다.
- [갱신 토큰 만료 조건](https://developers.google.com/identity/protocols/oauth2)에 따르면 외부 앱이 테스트 게시 상태이고 Gmail 읽기 범위를 요청하면 갱신 토큰도 7일 후 만료된다. 사용자 유형이 외부라는 정보만으로 게시 상태를 단정하지 않는다.
- 장기 저장을 도입할 경우 [Google 권장사항](https://developers.google.com/identity/protocols/oauth2/resources/best-practices)에 따라 갱신 토큰을 암호화하고 키를 저장소와 분리한다. 로그·브라우저·오류 응답에 토큰을 남기지 않는다. 사용자별 동시 갱신을 막고 해제 시 저장된 토큰과 대기 작업을 제거한다. 갱신 권한이 취소되면 자동 확인을 멈추고 재연결을 안내한다.
- 장기 연결 전 결정할 사항은 저장 기간과 키 관리 방식, 앱의 게시 상태, Google 측 동의 철회와 기존 로그인에 미칠 영향이다.
