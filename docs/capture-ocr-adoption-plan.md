# 문항 캡처 OCR 도입안 (F07, 2026-12-21)

이 문서는 설치 전 제안 당시 기록이다. 이후 사용자가 승인해 구현·검증했으며 현재 기준은 [첫 구현 계약](capture-ocr-contract.md)과 [최종 검증 기록](capture-ocr-validation.md)이다.

상태: **도입 검토 완료를 위한 제안·설치 전**. 기존 PDF/DOCX 추출은 구현됐지만 실제 캡처 OCR은 미연결이다. 이 문서에 적힌 엔진을 아직 설치·실행하지 않았으며 정확도·성능 통과 기록이 아니다. [캡처 판독 초기 설계](capture-recognition-design.md)와 V14의 기존 문서 작업을 대조한 이번 단계 공통 결정안이다. 세부 검토는 [실행 구성](ocr-runtime-review.md)·[작업/문항 반영](ocr-flow-review.md)을 따른다. 충돌하면 이 공통 도입안을 우선한다.

## 추천과 비교

| 선택 | 비용·데이터 경계 | 도입 영향·미확인 |
|---|---|---|
| **추천: 로컬 Tesseract5.5.6 CLI, kor+eng** | Apache2.0 엔진·모델. OCR API 사용료 없음, 이미지 처리 중 외부 전송 없음 | 기존 backend 이미지에 native 실행파일/언어 데이터/Leptonica 런타임 추가. PC CPU/RAM 사용·인식률은 측정 필요 |
| Java JNI/Tess4J | 로컬 실행 가능 | 같은 native 엔진 관리에 JNI/Java 래퍼가 더 필요. 첫 단위에서는 추가하지 않음 |
| 외부 OCR/비전 | 공급자별 키·가격·전송/보관 정책 확인 필요 | 공급자 미선택. 무료 구간·정확도 우위를 약속하지 않으며 이번 추천에 포함하지 않음 |

Windows에 직접 설치하거나 별도 서비스·Redis·Python 환경을 추가하지 않는다. 기존 Java25/Spring Boot/Next/PostgreSQL 버전과 베이스 이미지 digest는 유지한다. 변경 대상은 기존 backend 컨테이너 이미지 안의 OCR 실행 구성이다. 외부 네트워크는 이미지 빌드의 공개 소스/모델 다운로드에만 필요하며, 사용자 캡처를 보내는 외부 OCR 호출은 넣지 않는 안이다.

## 확인한 고정 후보

2026-12-21 공식 릴리스/모델 안내와 공개 GitHub 메타데이터를 조회했다. 기존 `apply-track-backend` 이미지의 `/etc/os-release`를 읽는 일회성 컨테이너는 Ubuntu26.04.1 LTS/resolute를 출력했고 종료됐다. 이 OS 확인은 OCR 호환성·설치 검증이 아니다.

| 항목 | 고정 제안·확인 근거 |
|---|---|
| 엔진 | Tesseract5.5.6, upstream commit `fd17c671c51d6f752f5497345b8cd789297042a6`. 공식 릴리스 존재 확인 |
| 모델 집합 | `tesseract-ocr/tessdata_fast` commit `87416418657359cb625c412a48b6e1d6d41c29bd` |
| 한국어 | `kor.traineddata` metadata 1,677,415 bytes, Git blob ID `60986d44497689f3abace0b148199476d93292e1` |
| 영어 | `eng.traineddata` metadata 4,113,088 bytes, Git blob ID `bbef4675053b5b468cdb477053e28b1c698ba08e` |
| 실행 정책 | 언어 `kor+eng`, LSTM `--oem 1`. 기본 `--psm 6`으로 시작해 합성/비식별 캡처로 검증. 다른 분할 모드는 별도 비교 후 정책 버전으로 고정 |

위 Git 객체 ID는 실제 파일의 SHA-256 체크섬이 아니다. 소스/모델의 SHA-256·런타임/빌드 라이브러리 버전 목록은 승인 후 공개 아티팩트를 취득할 때 검증·기록하고, 설치 완료 전에는 재현 가능한 빌드를 검증했다고 쓰지 않는다. `latest`·실행 시 원격 모델 다운로드는 사용하지 않는다.

공식 근거: [5.5.6 릴리스](https://github.com/tesseract-ocr/tesseract/releases/tag/5.5.6), [모델 선택과 OEM](https://tesseract-ocr.github.io/tessdoc/Data-Files), [컴파일 의존성](https://tesseract-ocr.github.io/tessdoc/Compiling.html), [이미지 품질·페이지 분할](https://tesseract-ocr.github.io/tessdoc/ImproveQuality.html), [엔진 라이선스](https://github.com/tesseract-ocr/tesseract/blob/5.5.6/LICENSE), [모델 라이선스](https://github.com/tesseract-ocr/tessdata_fast/blob/87416418657359cb625c412a48b6e1d6d41c29bd/LICENSE). 오래된 컴파일 가이드의 OS/패키지 예를 현재 Ubuntu 패키지 버전으로 복사하지 않는다.

## 설치 전에 확인할 변경안

`backend/Dockerfile.dev`를 다음 구조로 변경하는 안이다. **아직 실제 Dockerfile을 수정하거나 빌드하지 않았다.**

```text
현재와 같은 pinned Temurin25 베이스 → OCR builder stage
  C/C++17 빌드 도구·CMake/pkg-config·Leptonica 개발 패키지
  고정 Tesseract5.5.6 소스/체크섬 확인 → CLI 빌드 (학습 도구 제외)
현재와 같은 pinned Temurin25 베이스 → 기존 backend runtime stage
  필요한 native 런타임 라이브러리만 설치/버전 기록
  builder의 CLI·해당 공유 라이브러리와 고정 kor/eng 데이터만 복사
  기존 Gradle/JAR 기동 명령 유지
```

builder의 compiler/개발 헤더는 최종 이미지에 남기지 않는다. 실제 CMake 옵션·Leptonica 요구/설치 가능한 패키지·공유 라이브러리 누락은 해당 고정 버전의 빌드와 `--version`, `--list-langs`로 확인한다. 빌드 전에는 전체 이미지 크기·RAM이나 실행 시간을 추정 수치로 약속하지 않는다. 런타임은 네트워크 다운로드 없이 동작해야 한다.

Java 어댑터는 shell 문자열 대신 고정 executable/인자 배열의 `ProcessBuilder`를 사용한다. 사용자 파일명/경로/언어·PSM·추가 옵션은 명령으로 받지 않는다. 소유한 READY PNG/JPEG를 전용 비공개 임시 파일로 복사하고 `kor+eng`로 실행하며, 종료/실패/타임아웃에 프로세스와 임시 파일을 정리한다. stdout/stderr는 각각 크기를 제한하고 병렬 drain해 교착을 막는다. 외부 오류 원문/파일경로/캡처 텍스트는 로그나 API 오류 본문에 넣지 않는다.

첫 자원안은 기존 공유 worker1, native OpenMP thread1, wall-clock30초, OCR stdout100000 UTF-16자와 바이트 상한, 임시 입력10MiB 이하다. OCR에만 별도 입력 한도를 제안한다: 최대1200만화소·각6000px. 업로드의 기존4000만화소/30000px 정책을 변경하지 않고, 초과 이미지는 무단 축소 대신 OCR 한도 안내/다시 캡처를 요청한다. 수치는 승인 후 측정할 초기 정책안이다. 한도 초과는 정상 완료/전체 판독으로 표시하지 않는다.

프로세스 deadline 때 종료 요청→유예→강제 종료 및 자식 프로세스 정리→실제 종료 확인 후 다음 작업을 시작한다. 종료를 확인하지 못하면 해당 worker에서 새 프로세스를 겹쳐 실행하지 않는다. 프로세스 종료 기능만으로 기존 backend 전체의 메모리 격리를 보장하지 않는다. worker claim/lease는 결과 게시 권한이며 OS 자원 종료와 별개다.

## 기존 작업·화면 연결안

V14를 수정하지 않고 V15에서 기존 `content_extraction`을 확장할 계획이다. 문서와 캡처의 출처 XOR, 같은 지원·소유자·정확 파일 FK, 종류별 pipeline/엔진/nullable 문서 필드와 retry source 규칙을 확정해야 한다. 별도 OCR 화면용 작업 저장소나 가짜 documentVersionId를 만들지 않는다. DOCUMENT_TEXT 기존 응답/권한·과거 데이터는 유지한다.

기존 지속 큐·worker1·소유자당 미종료3개·재시도·lease 게시 규칙은 양쪽 종류가 공유한다. 캡처 예약은 활성 PREPARING 지원/활성 캡처/소유 READY 파일 필수다. 부모 소유권/휴지통 검사는 항상 먼저, 같은 명령 재전송은 엔진 미구성·현재 캡처 숨김/지원 완료 검사보다 먼저다. 캡처 작업 조회는 지원 범위를 추가 검사한다. 문서 작업을 어느 한 지원의 휴지통 상태에 종속시키지 않는다.

픽셀→OCR 원문→문항 후보→사용자 로컬 초안/수정→기존 PUT questions 저장·확인으로 분리한다. OCR이 성공해도 문항/초안/확정본/지원 상태를 자동 변경하지 않는다. 제한/바이트/공백이 불명확하면 null/UNKNOWN, 확인 체크는 false다. 문항 경계가 불확실하거나 문구5000자/총30개를 넘으면 무단 절단·자동 분할 대신 원문을 보여주고 사용자가 구분한다. 여러 캡처의 같은 문구를 자동 중복 제거하지 않는다.

후보 ID는 작업 내에서 안정적으로 보존한다. 실제 question UUID는 사용자가 임시 초안에 반영하는 명령마다 한 번 생성하고 저장 재시도에서 유지한다. 늦은 OCR 결과는 수동 입력을 덮지 않으며, 전체 문항 저장은 기존 preparation_revision 충돌 검사로 처리한다. 숨긴 캡처/지원 완료의 결과는 이력으로 보관할 수 있어도 자동 반영하지 않고, 지원 휴지통에서는 조회를 차단한다. OCR 원문·구조화 후보는 불변 출력 스냅샷이고 정규 문항은 기존 question 행이다.

설정 flag만으로 `automaticExtractionAvailable=true`를 만들지 않는다. 승인된 CLI 버전/kor·eng 데이터 존재·설정 및 실제 어댑터 연결을 확인한 뒤 true로 제공하고, 미구성은 새 요청503/행 없음·직접 입력 안내를 유지한다. 실제 이미지 인식 성공과 합성 어댑터·미구성 테스트를 구분한다.

## 승인 후 완료 기준과 병렬 분담

먼저 승인된 이미지 구성으로 CLI 버전/모델과 최소 한국어·영어 합성 캡처 판독, 종료/자원 한도를 검증한다. 엔진 단독 smoke 성공 뒤 고정된 계약으로 ① ProcessBuilder OCR 어댑터/이미지 빌드 ② V15·작업 API/worker 분기 ③ 캡처 판독·후보 비교/반영 UI를 별도 worktree로 병렬 진행한다. 루트가 출처/FK·응답 계약/한도와 통합 검증을 담당한다.

검증은 선명한 한국어·혼합 영어·흐림·작은 글씨·다단/여러 문항·PNG/JPEG·빈 이미지·입력/출력 초과·실제 프로세스 timeout/잔여 프로세스·임시 파일 정리·소유권/휴지통·같은 명령/재시도·lease fencing·수동 편집 경합을 포함한다. 한국어 시험용 폰트/합성 fixture 생성 도구가 추가로 필요하면 빌드/테스트 전용 범위를 구체화하고 원본 학습 자료나 개인 캡처를 공개 저장소에 넣지 않는다. 이미지 크기별 시간·RSS·최대 동시 프로세스를 실측하고 한도를 조정한다.

현재 검증은 공식 문서·GitHub 메타데이터, 기존 코드/컨테이너 OS/설계 대조뿐이다. 엔진/모델 다운로드·설치·빌드·OCR 실행·V15·코드/화면 변경은 하지 않았다. 기존279/168/HTTP282는 OCR 통과 건수가 아니다. **위 native OCR 실행 구성 도입을 사용자에게 확인한 뒤 설치·구현한다.**
