# Google 계정 로그인 계약

작성: 2026-12-19, 갱신: 2026-12-20. 서비스 로그인은 사용자 선택으로 Google 계정으로 확정했다. 조건부 OIDC·세션 보안 기반은 구현했으며 내부 계정 DB 매핑과 실제 Google 연결 검증은 남아 있다. 아래는 [첫 API 계약](api-contract.md)의 소유권을 연결하기 위한 구현 기본안이다.

## 구현된 기반과 남은 범위

- `auth/adapter/web/AuthenticationConfiguration`이 자격 증명 두 값이 모두 있을 때만 Google OIDC 로그인을 활성화한다. 미설정으로 앱이 실패하거나 임시 사용자로 로그인하지 않는다. `openid email profile`만 요청하고 Gmail 권한은 요청하지 않는다.
- `/api/auth/status`, `/api/auth/csrf`, `/api/auth/session`, POST `/api/auth/logout`을 제공한다. 세션 응답은 표시 이름만 포함하며 Google sub·토큰·이메일을 소유자 UUID로 반환하지 않는다. 세션 쿠키는 HttpOnly/SameSite=Lax, 기본 수명 30분이다. Secure는 HTTPS 배포에서 활성화한다.
- 공개 준비 상태와 인증 준비 경로, 공고 메타데이터 추출 경로 외 요청은 인증을 요구한다. 공고 추출 POST도 CSRF 검사를 받으며 로그아웃도 유효 CSRF가 필요하다. API 인증 실패는 401을 반환한다.
- MockMvc 보안 검증 3건으로 설정 유무, 표준 Google authorization redirect와 Gmail 범위 제외, 미인증 접근·CSRF·로그아웃 응답을 확인했고 bootJar가 성공했다. 실제 Google callback/token 교환/브라우저 로그인 성공, 내부 UUID 영속 연결·동시 계정 생성 방지는 검증하지 않았다.
- 아래 소유권 연결은 목표 계약이다. 현재 인증된 세션을 실제 지원 저장에 사용할 내부 UUID로 연결하는 기능은 아직 없다. 지원 저장·타인 데이터 접근 검증은 계정 스키마/마이그레이션을 구현할 때 함께 진행한다.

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

실제 Google 로그인에는 OAuth 웹 클라이언트와 정확한 redirect URI 등록이 필요하다. Client ID·Client Secret은 로컬 비밀 설정에 공급하고 비밀번호·원문 토큰·비밀값을 채팅이나 Git에 넣지 않는다. 이 문서 작성으로 Google Cloud 프로젝트·클라이언트·과금 자원을 생성하지 않았다.

테스트에서는 미인증 접근, 인증 실패/취소, 같은 계정 재로그인, 다른 이용자의 지원 접근, CSRF 누락, 로그아웃 후 접근, 동시 계정 연결을 확인한다. 테스트용 인증 주입과 실제 Google 브라우저 로그인 성공을 구별한다. 현재는 공식 문서와 기존 소유권 계약을 대조한 상태이며 인증 구현 완료가 아니다.
