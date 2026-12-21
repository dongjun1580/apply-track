# OCR 엔진 런타임 이미지 구현 기록

2026-12-21. 사용자가 승인한 범위는 기존 backend 컨테이너 안의 **Tesseract 5.5.6 CLI + tessdata_fast kor+eng** 이미지 구성이다. 기준 문서는 [도입안](capture-ocr-adoption-plan.md)과 [실행 검토](ocr-runtime-review.md)다. 최신 애플리케이션 연결은 [캡처 OCR 첫 구현 계약](capture-ocr-contract.md)을 따른다. Compose 서비스와 캐시 볼륨은 기존 `backend`/`frontend`/`db`와 Gradle/npm 캐시를 유지한다.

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
- 폰트는 공개 noto-cjk의 시험용 다운로드만 사용했고 저장소·런타임 이미지에 추가하지 않았다. 시험 폰트 SHA256=`6bcb2a0703aa137e874fc2dffa85f6c21ba9a67fa329e81b8c801663af7e992a`. 사용자 파일을 사용하거나 외부로 전송하지 않았다. 이 CLI 관측만으로 Java/API 결합을 검증했다고 보지 않는다. 최종 결합 검증은 [캡처 OCR 검증 기록](capture-ocr-validation.md)을 따른다.

같은 생성기로 변형한 합성 PNG를 1536MiB 한도 일회성 컨테이너에서 추가 실행했다. 아래 시간·메모리는 각 1회/20ms 간격 표본이며 엔진 프로세스만의 관측값이다. 전체 backend JVM 메모리나 일반 정확도를 보장하지 않는다.

| 합성 입력 | 관측 결과 | wall ms / 관측 VmHWM KiB |
|---|---|---|
| 9×9 평균 필터 3회 흐림 | 한국어 오인식이 많음. 영어도 일부 오인식 | 328 / 59308 |
| 14px 작은 글씨 | 한국어 일부를 영문으로 오인식 | 222 / 50852 |
| 2열 문항 화면 | 같은 높이의 두 열을 한 줄로 섞음. 일부 글자 오인식 | 346 / 59696 |
| 6000×2000, 1200만화소 | 처리 완료, 일부 한국어 오인식 | 740 / 170056 |

따라서 성공 상태는 올바른 문항·문항 경계·글자 수 제한을 보장하지 않는다. 원문과 `OCR_UNVERIFIED`/`LAYOUT_UNVERIFIED`를 보여 주고 사용자 편집·확인 단계를 유지한다. 이미지 전처리·다단 분리·의미 후보 생성은 이번에 추가하지 않았다.

## 애플리케이션 연결과 남은 검증

- 운영 기본값은 `applytrack.ocr.enabled=true`다. 가용성은 설정, CLI 버전 5.5.6, kor/eng 모델, 실제 어댑터 연결로 판단한다. 준비 조회의 `automaticExtractionAvailable`는 이 가용성을 따른다.
- 일반 계약 테스트는 `applytrack.ocr.enabled=false`로 두고 가짜 제공자를 쓸 수 있다. 실제 native 흐름은 `applytrack.ocr.enabled=true`와 실제 엔진·실제 이미지가 필요하다. 가짜 CLI/스텁은 실제 OCR이 아니다.
- 합성 CLI 판독과 Docker 빌드는 위 기록대로 확인했다. 최종 백엔드306건/bootJar·실제 native 결합3건·어댑터13건과 HTTP277조건은 [검증 기록](capture-ocr-validation.md)을 따른다. 실제 로그인 브라우저 조작은 미검증이다. 합성 이미지 결과를 사용자 캡처 정확도나 일반 RSS/성능 보장으로 쓰지 않는다.

확인한 smoke 명령:

```text
/opt/applytrack/ocr/bin/tesseract --version
TESSDATA_PREFIX=/opt/applytrack/ocr/share/tessdata /opt/applytrack/ocr/bin/tesseract --list-langs
cat /opt/applytrack/ocr/share/inventory/ocr-runtime-inventory.txt
OMP_THREAD_LIMIT=1 /opt/applytrack/ocr/bin/tesseract <synthetic.png> stdout -l kor+eng --oem 1 --psm 6
```

`--list-langs`에 `kor`와 `eng`가 있어야 한다. 기존 backend healthcheck는 계속 `curl`과 actuator readiness다.
