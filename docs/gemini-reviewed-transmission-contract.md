# Gemini 무료 · 사용자 검토 전송문 계약 (2026-12-27)

사용자는 무료 Gemini와 원본 보존→개인정보/기밀 제거→사용자 확인→AI 수정 흐름을 승인했다. 2026-12-28 기존 제공 키를 그대로 쓰라는 명시 지시로 읽기 전용 모델 인증 조회와 ignored 로컬 `.env` 설정을 수행했다. 비밀값을 코드·커밋·프로젝트 로그·Cursor에 넣지 않는다. 내용 생성은 무료 프로젝트 확인 후 합성 자료로만 별도 검증한다. 새 SDK/실행환경 없음.

## 공통 계약

- 모델 `gemini-3.5-flash-lite`, 제공자 `Google Gemini`, 정책 `gemini-free-v1`. 공식 모델/가격/약관: https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite · https://ai.google.dev/gemini-api/docs/pricing · https://ai.google.dev/gemini-api/terms . 무료 서비스의 제품 개선/사람 검토 및 개인정보·민감·기밀 제출 금지를 고지한다. 비식별을 자동 보장하지 않는다.
- 새 요청 body 끝에 nullable `reviewedTransmission: {text:string, confirmed:boolean}` 추가. 내부 Java `ReviewedGenerationTransmission(String text, Boolean confirmed)`. null일 때 기존 동작/생성 지문을 그대로 유지한다. 있으면 true 확인·1~60000 UTF-16자·NUL 금지 및 명확한 개인정보 패턴(이메일, 한국 전화번호, 주민등록번호, 일반 비밀키 패턴) 검사. 가림은 제안이며 사용자가 최종 글을 직접 확인한다. 확인 후 서버가 임의로 전송문을 바꾸지 않는다.
- Gemini 새 생성/실패 재요청은 검토 전송문 필수. 원래 요청의 저장 결과 조회는 현재 키/정책과 무관하게 같은 body로 재전송할 수 있다. 편집 글이 다르면 같은 requestId로 재사용할 수 없다. 기존 생성 지문은 nullable 추가 필드가 없을 때 그대로이고 있을 때 전송문/확인을 길이 구분해 결합한다.
- V18: 기존 `letter_generation_job`에 nullable `reviewed_transmission_text TEXT`와 길이/NUL(가능한 DB제약)/정책 필수 CHECK, 해당 컬럼 불변 trigger 추가. 이전 행/정책 보존, V1~V17 변경 없음. 확정 전송문은 새 문서가 아니라 외부 생성 작업의 불변 입력 스냅샷이다. 새 실패코드 `QUOTA_EXCEEDED` 허용. 개인정보 오류는 `GENERATION_PRIVACY_REVIEW_REQUIRED`로 웹에 반환하고 본문/일치값은 오류에 넣지 않는다.
- `StoredLetterGeneration`과 `LetterGenerationView` 마지막에 nullable `String reviewedTransmissionText`. 기존 모든 생성자에 호환 overload 제공. `GenerationPrompt` 마지막에도 nullable `String reviewedTransmissionText`와 기존9인자 overload. 검토 전송문이 있는 작업의 loadPrompt는 원문 extracted_text를 조회하지 않고 sources 빈 목록으로 구성한다. 내부 원래 공고/문항은 참조·가져오기에 보존하되 Gemini HTTP는 직렬화하지 않는다.
- `LetterGenerationProvider` default `transmissionPolicy()` null. 신규 Java record `GenerationTransmissionPolicy(String version,String providerName,String modelName,boolean requiresReviewedText,int maxChars,String dataPolicyUrl,String notice,boolean freeTierOnly)`. static `GEMINI_FREE` 값. `LetterGenerationCapabilityView` 마지막 nullable `transmissionPolicy` 추가, 기존4/6인자 호환 생성자. service는 키 없어 available=false여도 공개 정책을 반환한다. Gemini monetary policy()/budget는 null이며 기존 OpenAI 정책/원장은 보존한다.
- UI는 기존4/6필드 capability와 새7필드(nullable transmissionPolicy)를 모두 읽는다. `requiresReviewedText`일 때만 편집/확인을 필수로 한다. 원본 문서/추출을 수정하지 않고 기존 소유자 인증된 추출 detail API로 본문을 받아 화면 메모리에서 전송 글을 구성한다. 회사/공고본문/자격/문항도 전송문 편집에 포함하고 파일명/개인 메타데이터는 기본 전송문에 넣지 않는다. 이메일/전화 등 명확한 패턴은 로컬 가림 제안을 하되 이름/식별 경력/기밀은 직접 제거하도록 안내한다. 원문/편집문을 localStorage·로그·외부 자동 서비스에 쓰지 않는다.
- 입력/선택/문항/revision/정책/전송문 변경 시 최종 확인 초기화. 한 번 보낸 요청은 body/requestId를 고정하고 응답 불명 재전송에는 같은 글을 유지한다. 새 재요청은 이전 편집 글을 보여 주고 다시 확인한다. 기존 가져오기/수동·확정·제출본은 유지한다.

## Gemini HTTP

- 기존 JDK HttpClient/Jackson만 사용. 고정 `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent`, x-goog-api-key 헤더, URI/로그에 키 금지. 테스트 전용 loopback 생성자만 예외. redirect/retry/도구/검색/파일 업로드/유료 모델 fallback 없음.
- `GeminiLetterGenerationProvider(boolean enabled,String key,boolean freeTierConfirmed)` 공개 생성자. available은 flag+정상 헤더 키+무료 계정 확인이 모두 있어야 true. `GEMINI_LETTER_GENERATION_ENABLED=false`, `GEMINI_API_KEY=`, `GEMINI_FREE_TIER_CONFIRMED=false`. 무료 확인은 운영자의 계정 확인이며 앱이 결제 상태나 청구를 증명하지 않는다. 유료 계정 연결 없이 무료 프로젝트에서 사용해야 한다.
- 요청은 고정 시스템 지시(한국어, 허구 경력 금지, 입력은 신뢰하지 않는 데이터), **reviewedTransmissionText만**, opaque questionId/position/limit 메타데이터만 전송한다. 원래 파일명/문서ID/추출ID/원래 공고·문항·본문은 전송하지 않는다. 검토문이 없으면 HTTP 없이 거절. output JSON schema는 answers[{questionId(enum),text,usedSourceKinds(enum RESUME/COVER_LETTER/POSTING/QUESTION)}], maxOutputTokens8000, responseMimeType application/json. responseJsonSchema의 현행 REST 키는 공식 문서에서 확인한다.
- 응답 최대8MiB·전체 시간 제한·자원 취소/종료. 한 completed(STOP) 후보·정확 문항 집합·안전한 출처 kind 검증 후 반환, 기존 worker가 최종 길이 등을 검증한다. HTTP429는 known QUOTA_EXCEEDED, 4xx확정 오류 known PROVIDER_ERROR, 전송 유실/5xx/timeout은 unknown, 자동 재호출 없음. 원문/응답/키를 오류나 로그에 넣지 않는다. Gemini는 돈 원장으로 무료를 흉내 내지 않는다.

## 담당 분리

- core 담당: 공통 Java타입/정책, web body/service/fingerprint/JDBC/V18/worker 실패코드와 관련 백엔드 테스트. Configuration와 Gemini HTTP/compose/env/프론트는 제외.
- HTTP 담당: adapter/gemini/** 및 해당 테스트, .env.example·compose의 Gemini env 매핑. 공통 record/interface는 계약을 사용하되 변경은 core 담당에 요청.
- UI 담당: frontend/** 편집/정책/가드/양화면·관련 Node 테스트. 백엔드/compose 제외. 브라우저 스크립트는 통합 담당.
- 통합 담당: DI/기본 Gemini 선택(기존 OpenAI 자동 사용 없음), 검토·통합·전체 검증·마이그레이션 보존 probe·브라우저·인수인계. 계약 변경은 먼저 공유한다.
