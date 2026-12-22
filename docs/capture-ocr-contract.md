# 캡처 OCR 첫 구현 계약

2026-12-21. 사용자가 [도입안](capture-ocr-adoption-plan.md)의 기존 backend 안 Tesseract 5.5.6 kor+eng를 승인했다. 이 문서가 첫 구현의 현재 계약이다. 설계 당시 검토안은 [캡처 판독 설계](capture-recognition-design.md)에 남기며, 충돌하면 이 계약을 우선한다. 전체 MVP 완료가 아니다. AI·Gmail은 후속이다.

## 범위

첫 범위는 **불변 OCR 원문 스냅샷 → 미리보기 조각 → 사용자 편집 글 → 로컬 새 문항(미확인, 제한 null/`UNKNOWN`) → 기존 PUT questions**다. 의미에 따른 문항 후보 JSON, 후보 ID, 자동 문항 분할·제한 추정은 구현하지 않았다. 작업+미리보기 위치로 출처를 식별한다.

- 기존 backend 이미지 안의 Tesseract 5.5.6 CLI, 고정 tessdata_fast kor+eng. 실행 파일 `/opt/applytrack/ocr/bin/tesseract`, 모델 `/opt/applytrack/ocr/share/tessdata`. 플래그는 `-l kor+eng --oem 1 --psm 6`, `OMP_THREAD_LIMIT=1`. 기존 Java/DB/Next 버전과 Compose `backend`/`frontend`/`db`, Gradle/npm 캐시는 유지한다.
- `content_extraction`과 단일 worker, 소유자당 미종료 3개, lease 60초/최대 3 claim을 문서·캡처가 공유한다. V14를 유지하고 V15에서 출처 XOR·정확 파일·같은 지원·소유자 FK·종류별 재시도를 확장한다. `(owner_id, kind, request_id)` 유일은 유지한다. 기존 문서 응답은 바꾸지 않는다. 상세는 [데이터 모델 18절](data-model.md#18-캡처-ocr-작업의-물리-확장-f07-2026-12-21)을 따른다.
- 캡처 전용 경로는 `/api/applications/{appId}/preparation` 아래 POST `/captures/{captureId}/extractions`, GET `/extractions?captureId=&page=&size=`, GET `/extractions/{id}`, GET `/extractions/{id}/preview`다. 요청은 `{requestId,retryOf?}`, 새 작업 202/동일 명령 200. 소유권·부모 휴지통 검사는 재전송보다 먼저, 동일 명령 반환은 제공자 가용성·현재 숨김/제출 상태보다 먼저다.
- 새 작업은 활성 PREPARING 지원·활성 캡처·소유 READY 원본만 받는다. 숨김/지원 완료의 과거 결과는 API로 읽을 수 있고, 휴지통은 404다. 새 claim 시 부모 휴지통이면 `SOURCE_UNAVAILABLE` 실패, 이미 실행 중인 결과는 이력으로 저장할 수 있다.
- 성공 결과는 불변 OCR 원문과 2000 UTF-16자 단위 미리보기다. 경고는 `OCR_UNVERIFIED`/`LAYOUT_UNVERIFIED`, completeness는 `UNVERIFIED`다. 캡처 작업은 문서 검토 API를 쓰지 않는다.
- 문항 추가는 미확인·제한 null/`UNKNOWN`이고 새 UUID는 해당 추가 시 한 번 만든다. 저장은 기존 PUT questions와 preparation revision을 사용한다. 자동 절단·문항 분할·중복 제거·자동 저장·자동 확인은 없다. 문구 5000자/총 30개 한도를 안내하고 수동 초안을 늦은 폴링이 덮지 않는다.
- OCR 입력은 업로드 10MiB/4000만 화소와 별도로 1200만 화소/긴 변 6000px를 검사한다. 프로세스 출력 100000 UTF-16자·바이트 상한·최대 30초, 동시 1개·OMP 1. 강제 종료와 자손 종료를 확인하기 전 다음 프로세스를 시작하지 않는다. JVM/컨테이너 전체 메모리 격리를 뜻하지 않는다.
- 가용성은 설정뿐 아니라 CLI 버전·kor/eng 모델과 실제 어댑터 연결로 판단한다. 운영 기본값은 `applytrack.ocr.enabled=true`다. 미구성이면 새 요청 503/새 행 없음과 문항 직접 입력 경로를 유지한다. 준비 GET의 `automaticExtractionAvailable`는 이 가용성을 따른다.

## 화면 제한

준비 화면 `/applications/{id}/preparation`은 활성 캡처마다 읽기 패널을 둔다. 성공 미리보기 조각을 고친 뒤 로컬 문항 초안에 넣고, 저장 전에는 서버 문항이 바뀌지 않는다. 숨긴 캡처·지원 완료의 결과 이력은 API로 허용한다. 현재 준비 화면의 활성 캡처 목록과 별개로 [판독 이력](capture-history-contract.md)에서 제거한 캡처의 원본과 결과를 읽기 전용으로 확인한다.

## 검증 구분

- 고정 소스/모델/라이선스 SHA256은 `backend/docker/ocr/artifacts.manifest`에 계산·기록했고 Docker 빌드가 통과했다. 이미지에서 Tesseract 5.5.6, Leptonica 1.86.0, kor/eng 두 언어를 확인했다.
- 합성 1600×500 PNG/JPEG에서 한국어 두 문장과 영어 한 문장을 실제 CLI로 읽었다. PNG 343ms/관측 VmHWM 58388KiB, JPG 246ms/57956KiB는 20ms 표본의 단일 이미지이며 일반 RSS·성능 보장이 아니다. 빈 이미지는 빈 출력이었다.
- 프론트 179건/lint/typecheck/build는 통과했다.
- 가짜 CLI 어댑터13건은 최종 전체 회귀에 포함해 통과했다. 일반 계약 테스트는 OCR을 끄고 가짜 제공자를 쓸 수 있으며, 이 결과는 실제 OCR이 아니다. native 흐름은 `applytrack.ocr.enabled=true`와 실제 엔진·실제 이미지가 필요하다.
- 독립 스키마의 V14→V15는 기존 검토 문서 텍스트 스냅샷·요청 유일·XOR·정확한 문서 FK를 확인하고 롤백했다.
- 최종 전체 백엔드306건/bootJar와 HTTP277조건이 통과했다. 실제 native 결합3건과 별도 어댑터13건을 구분하며 [검증 기록](capture-ocr-validation.md)을 따른다. 실제 로그인 브라우저 조작은 미검증이다.
