# 로컬 Google 로그인 연결

현재 구현된 Spring Security 서버 로그인에 사용할 OAuth 웹 클라이언트를 준비한다. Google 로그인은 Gmail 읽기 동의와 별개다. 현재 요청 범위는 `openid email profile`뿐이다.

## 1. Google 계정에서 준비할 값

1. [Google Cloud Console](https://console.cloud.google.com/)에서 프로젝트를 선택하거나 Apply Track 개발용 프로젝트를 만든다.
2. **Google Auth platform**에서 앱 이름·지원/연락 이메일 등 표시된 기본 설정을 완료한다. 개인 Google 계정의 개발 앱은 External 대상 설정을 사용하고 테스트 사용자 등록이 필요한 경우 본인 계정을 추가한다.
3. **Clients → Create client → Web application**을 선택한다. 이름 예시는 `Apply Track Local`이다.
4. **Authorized redirect URIs**에 아래 주소를 정확히 등록한다. 서버가 코드를 받는 주소이며 프론트 주소가 아니다.

```text
http://localhost:8080/login/oauth2/code/google
```

이 흐름은 Spring Security가 Google로 이동시키는 서버 로그인이다. 프론트 JavaScript에 Client Secret을 넣거나 서비스 계정 키·Gmail 권한을 만들지 않는다. 포트/호스트를 바꾸면 Console과 아래 환경변수 모두 일치시킨다.

OAuth Client ID와 Client Secret을 확인한다. 비밀값·다운로드한 자격 증명 JSON은 채팅/스크린샷/저장소에 올리지 않고 로컬 설정으로만 공급한다. 실제 Console 프로젝트·클라이언트 생성과 계정 동의는 계정 소유자가 진행한다.

근거: [Google OpenID Connect 설정](https://developers.google.com/identity/openid-connect/openid-connect#settingupoauth2), [서버 웹 앱 OAuth 흐름](https://developers.google.com/identity/protocols/oauth2/web-server). Console의 메뉴/안내 문구가 다르면 공식 안내를 따른다.

## 2. 로컬 설정

기존 프로젝트 루트 `.env`를 열고 아래 항목만 채운다. 기존 DB 비밀번호를 바꾸거나 `.env.example`로 덮어쓰지 않는다. 아래 값은 설명용 자리표시자다.

```dotenv
GOOGLE_CLIENT_ID=발급받은_클라이언트_ID
GOOGLE_CLIENT_SECRET=발급받은_클라이언트_시크릿
GOOGLE_REDIRECT_URI=http://localhost:8080/login/oauth2/code/google
FRONTEND_URL=http://localhost:3000
BACKEND_PUBLIC_URL=http://localhost:8080
```

`.env`는 Git에서 제외된다. 값이 없는 상태에서도 앱은 실행되지만 Google 로그인은 활성화되지 않는다. 로컬 HTTP에서는 `SESSION_COOKIE_SECURE=false`를 사용하고 HTTPS 환경 설정과 섞지 않는다.

프로젝트 루트 PowerShell에서 실행한다.

```powershell
docker compose up -d --wait --wait-timeout 300
./scripts/check-google-login.ps1
```

스크립트 종료코드0은 설정·Google 인증 이동 경로 확인, 2는 OAuth 설정 필요, 1은 서비스/설정 검사 실패다. 시크릿·인증 요청의 state나 전체 주소는 출력하지 않고 Google로 자동 이동하지도 않는다. 성공해도 실제 로그인·동의·callback 성공을 대신 검증하지 않는다.

## 3. 실제 브라우저 확인

입력 내용이 없는 상태에서 [공고 입력 화면](http://localhost:3000/applications/new)을 열어 Google 로그인부터 진행한다.

1. Google 로그인 후 서비스 화면으로 돌아와 표시 이름이 보이는지 확인한다.
2. 테스트용 회사·공고명을 직접 입력하고 **준비 중으로 저장**한다. 사람인 키가 없어도 직접 입력 저장은 가능하다.
3. 상세·목록에서 같은 지원을 다시 확인하고 준비 중 상태인지 확인한다.
4. 로그아웃 후 목록 데이터가 보이지 않는지 확인한다.
5. 같은 계정으로 다시 로그인해 이전 지원이 남아 있는지 확인한다.
6. 로그인 실패/취소 안내와 다른 계정에서 타인 상세가 노출되지 않는지도 확인한다.

오류가 나면 에러 종류와 어느 단계인지 알려준다. 토큰·시크릿·전체 callback URL은 공유하지 않는다. `redirect_uri_mismatch`는 Console에 등록한 redirect URI와 서버 설정의 정확한 일치를 먼저 확인한다.

확인 후 `docker compose stop`으로 서비스를 중지할 수 있다. DB 볼륨은 유지한다. 외부 설정 완료 전에는 이 절을 검증 완료로 기록하지 않는다.
