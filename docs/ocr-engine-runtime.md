# OCR 엔진 런타임 이미지 구현 기록

2026-12-21. 사용자가 승인한 범위는 기존 backend 컨테이너 안의 **Tesseract 5.5.6 CLI + tessdata_fast kor+eng** 이미지 구성이다. 기준 문서는 [도입안](capture-ocr-adoption-plan.md)과 [실행 검토](ocr-runtime-review.md)다. Java/TS/마이그레이션/Compose/애플리케이션 호출은 이번 범위가 아니다.

## 구현한 것

- `backend/Dockerfile.dev`를 같은 Temurin 25 digest의 멀티스테이지로 바꿨다. digest `sha256:a3004be8af9de358fb952d3535a3c3475d16d32430b9dff29f91a6fb8f9c8677`는 유지한다.
- 빌더에서만 C/C++·CMake·pkg-config·`libleptonica-dev`를 설치하고, 고정 커밋 `fd17c671c51d6f752f5497345b8cd789297042a6` 소스를 빌드한다. 학습 도구는 끈다. Leptonica는 승인되지 않은 소스 버전 대신 apt 개발 패키지를 쓴다.
- 런타임은 같은 digest 위에 CLI `/opt/applytrack/ocr/bin/tesseract`, 모델 `/opt/applytrack/ocr/share/tessdata/{kor,eng}.traineddata`, 엔진·모델 Apache 2.0 LICENSE, native 패키지 inventory를 둔다. 기존 `curl`, `/workspace` 복사, `/tmp` JAR 기동은 유지한다.
- `OMP_THREAD_LIMIT=1`, `TESSDATA_PREFIX=/opt/applytrack/ocr/share/tessdata`.
- `backend/docker/ocr/` 스크립트는 고정 URL 다운로드 후 SHA-256이 맞을 때만 압축 해제·빌드한다. 런타임은 모델·사용자 캡처를 네트워크로 받지 않는다. Tesseract CMake는 `DISABLE_CURL=ON`을 시도한다.
- 모델 커밋은 `87416418657359cb625c412a48b6e1d6d41c29bd`. 도입안에 있던 kor/eng 크기와 Git blob ID는 manifest에 옮겼다. Git blob ID는 SHA-256이 아니다.

## 루트 통합 검증 (2026-12-21)

- 공개 고정 소스·모델·LICENSE를 실제 다운로드해 SHA256을 계산하고 manifest에 기록했다. 이미지 빌드에서도 모든 체크섬 검사를 통과했다. 소스 archive는 codeload의 고정 커밋 URL이다.
- `apply-track-ocr-smoke` 이미지 빌드가 완료됐고 CLI5.5.6, Leptonica1.86.0, kor/eng 두 언어를 확인했다. CMake curl/archive 지원은 OFF다. 개발 헤더·static archive는 최종 복사 전에 제거했다.
- runtime 패키지는 `libleptonica6=1.86.0-1`, `libpng16-16t64=1.6.57-1ubuntu0.1`, `libjpeg-turbo8=2.1.5-4ubuntu4`, `libgomp1=16-20260322-1ubuntu1.1` 등이며 전체 inventory는 이미지 `/opt/applytrack/ocr/share/inventory/ocr-runtime-inventory.txt`에 남는다. apt 저장소는 snapshot 고정이 아니므로 미래 빌드의 패키지 바이트까지 동일하다고 보장하지 않는다.
- `scripts/GenerateOcrSmokeImages.java`와 로컬 시험용 NotoSansCJKkr-Regular 폰트로 만든 1600×500 PNG/JPEG에서 한국어 두 문장과 영어 한 문장을 읽었다. PNG343ms/관측 VmHWM58388KiB, JPG246ms/57956KiB. 20ms 간격 `/proc` 표본의 단일 실행이며 정확한 최대 RSS·전체 JVM 메모리·성능 보장은 아니다. blank PNG는 빈 출력이었다.
- 폰트는 공개 noto-cjk의 시험용 다운로드만 사용했고 저장소·런타임 이미지에 추가하지 않았다. 시험 폰트 SHA256=`6bcb2a0703aa137e874fc2dffa85f6c21ba9a67fa329e81b8c801663af7e992a`. 사용자 파일을 사용하거나 외부로 전송하지 않았다. 실제 사용자 캡처/흐림/다단 정확도와 Java/API 결합 검증은 별도다.

## 초안 작성 당시 미검증 기록 (위 실제 결과가 우선)

- 공개 curl/다운로드가 거절되어 소스 tarball, LICENSE, `kor.traineddata`, `eng.traineddata`의 **SHA-256을 계산하지 못했다**. `backend/docker/ocr/artifacts.manifest`의 SHA256 값은 `UNVERIFIED`이며, 이 상태에서는 빌드가 추출 전에 실패한다. 해시를 추정해 넣지 않았다.
- Ubuntu 26.04 `resolute`의 실제 apt 패키지 이름·버전, CMake 옵션 수락 여부, `--version`/`--list-langs`, 이미지 빌드, OCR smoke, 인식률, RAM/시간은 **미검증**이다.
- 런타임 Leptonica 패키지는 `libleptonica-dev`의 Depends에서 찾고, PNG/JPEG는 설치된 Leptonica의 `ldd`에 `libpng`/`libjpeg`가 있는지로 확인한다. soname 패키지 이름은 이번 세션에서 조회하지 못했다. 확인이 실패하면 root가 `ldd`/apt로 고친다.
- `automaticExtractionAvailable`는 계속 false여야 한다. 이 이미지 초안만으로 OCR 기능이 켜졌다고 보지 않는다.

## root가 먼저 할 확인

1. 고정 URL에서 공개 아티팩트를 받아 SHA-256을 계산하고 manifest에 기록한다. GitHub archive checksum은 재생성되면 달라질 수 있으므로, 불일치 시 검증을 건너뛰지 말고 다시 확인한다.
2. backend 이미지만 다시 빌드한다. Compose 서비스·볼륨·mem_limit는 이번 변경 대상이 아니다.
3. 빌드가 패키지명·CMake 옵션·`ldd`에서 실패하면 inventory/로그를 보고 런타임 의존만 고친다. 소스/모델 커밋과 Temurin digest는 바꾸지 않는다.

예상 smoke 명령. 통과 기록은 아직 없다. 합성 이미지 인식 결과를 정확도 주장으로 쓰지 않는다.

```text
/opt/applytrack/ocr/bin/tesseract --version
TESSDATA_PREFIX=/opt/applytrack/ocr/share/tessdata /opt/applytrack/ocr/bin/tesseract --list-langs
cat /opt/applytrack/ocr/share/inventory/ocr-runtime-inventory.txt
# 이후 root가 준비한 비식별 합성 PNG/JPEG만 사용
OMP_THREAD_LIMIT=1 /opt/applytrack/ocr/bin/tesseract <synthetic.png> stdout -l kor+eng --oem 1 --psm 6
```

`--list-langs`에 `kor`와 `eng`가 있어야 한다. 기존 backend healthcheck는 계속 `curl`과 actuator readiness다.
