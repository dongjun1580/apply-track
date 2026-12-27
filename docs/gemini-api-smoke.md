# Gemini API 스모크 준비

이 문서는 합성 요청 본문과 이후 수동 확인 절차만 적어 둔 준비 자료다. 이 문서를 작성하거나 읽는 동안 생성 호출을 하지 않는다. 제공 키의 모델 메타데이터 조회는 HTTP200으로 확인했지만 결제 상태·실제 생성 권한·응답 품질은 아직 확인하지 않았다.

요청 본문은 [gemini-live-request.json](fixtures/gemini-live-request.json)에 있다. 본문은 운영 어댑터와 같이 고정 시스템 지시, 사용자 `contents`의 검토 전송문·문항 메타데이터, `maxOutputTokens` 8000, `responseMimeType` `application/json`, `answers` 스키마를 담는다. 문항 식별자는 불투명 UUID `88888888-8888-4888-8888-888888888888`이고, 제한은 글자 500자·공백 포함이다. 회사·경험·문항 서술은 `reviewedTransmissionText`에만 있으며, 모두 가상 내용이다. 키, 헤더, 원본 문서 식별자, 파일 이름은 넣지 않는다.

## 이 API 스모크와 앱 전체 흐름

이 API 스모크는 앱의 Google 로그인이 필요하지 않다. 로그인, 문서 업로드, 전송문 편집·확인, 생성 작업 저장, 화면 가져오기는 앱 전체 흐름으로 따로 검증한다. 이 문서의 준비만으로 앱 전체 흐름이 끝났다고 보지 않는다.

## 호출 전에 확인할 것

생성 호출보다 먼저, 사용할 Google 프로젝트가 **유료 결제 없는 프로젝트**이고 **결제 계정이 연결되어 있지 않은지** 운영자가 직접 확인한다. 앱의 무료 확인 플래그나 키 존재만으로 무료·미청구를 증명하지 않는다. 유료 프로젝트이거나 결제 연결이 있으면 호출하지 않는다.

[AI Studio API Keys](https://aistudio.google.com/api-keys)에서 해당 프로젝트의 **Billing Tier**가 **Free**인지 확인한다. 확인을 위해 Set up billing이나 업그레이드를 누를 필요는 없다. [공식 요금제 설명](https://ai.google.dev/gemini-api/docs/billing)을 따른다.

모델 메타데이터 `GET`이 HTTP 200을 돌려주더라도, 그것은 생성 성공의 증거가 아니고 무료 사용의 증거도 아니다. 메타데이터 조회는 생성 호출을 대신하지 않는다.

키는 로컬에서만 다루고, 이 문서·픽스처·채팅·로그에 적지 않는다.

## 이후 수동 생성은 한 번만

준비가 끝난 뒤 운영자가 명시적으로 진행할 때만, 위 픽스처로 `gemini-3.5-flash-lite` 생성 요청을 **한 번** 보낸다. 자동 재시도, 실패 후 재호출, 다른 모델·유료 경로로의 fallback은 하지 않는다. 응답이 없거나 실패해도 같은 요청을 다시 보내지 않는다.

이 준비 단계에서는 그 한 번의 호출도 실행하지 않는다.

## 응답에서 볼 항목

한 번의 수동 호출이 나중에 이뤄지면 아래만 확인한다.

- `modelVersion`이 선택한 별칭 `gemini-3.5-flash-lite`이거나, 그 별칭에 날짜 접미사가 붙은 값인지
- 후보의 종료 이유가 `STOP`인지
- 답변의 문항 집합이 요청한 UUID 하나와 정확히 같은지
- 답변 글자 수가 공백을 포함해 500자 이하인지
- 전송문에 없는 경력·회사·수치·사실을 지어내지 않았는지

## 수동 실행기

Python 표준 라이브러리만 사용하며 추가 설치가 없다. 기본 명령은 네트워크나 파일 쓰기 없는 사전 점검이다.

출력의 `keyConfigured`는 로컬 키 존재/형식 점검이며 실제 인증·무료 요금제·생성 성공을 뜻하지 않는다. 환경변수는 로컬 `.env`보다 우선하며, 키 값은 출력하지 않는다.

```powershell
python scripts/check-gemini-api.py
```

운영자가 Google 프로젝트의 Free 상태와 결제 미연결을 직접 확인한 뒤 로컬 `.env`의 `GEMINI_LETTER_GENERATION_ENABLED=true`, `GEMINI_FREE_TIER_CONFIRMED=true`를 설정하고, 명시적으로 한 번만 실행한다.

```powershell
python scripts/check-gemini-api.py --generate-once
```

플래그는 운영자의 확인 기록이며 Google 결제 검증이 아니다. Google 로그인 없이 API 키만 사용하는 합성 요청 검사이고 앱 전체 흐름 검증은 별도다. 실제 키·요청·응답 JSON은 출력하지 않는다. 성공하면 후보 답변 텍스트만 ignored `.local/gemini-api-smoke-answer.txt`에 보관한다.

요청 직전에 `.local/gemini-api-smoke-attempt.json`을 배타적으로 만들며 성공·실패·시간 초과 모두 유지한다. 기록이 있으면 다시 호출하지 않는다. 결과 불명도 재시도하지 않으며 reset/force 옵션은 없다. 기존 결과를 덮어쓰지 않는다. 기본 점검과 실행 모두 고정 합성 fixture만 사용한다.

고정 HTTPS 목적지에 한 번만 POST하며 리디렉션을 따라가지 않는다. 소켓 대기 제한은30초, 응답 상한은8MiB다. 출력 모델·STOP 종료·정확 문항·500 UTF-16자 제한을 검사한다. 허구 사실 여부는 저장된 합성 후보를 사람이 검토해야 한다.

오프라인 검증은 임시 설정과 가짜 전송만 사용한다.

```powershell
python -m unittest discover -s scripts/tests -p test_gemini_api_check.py -v
```
