통합 검증 갱신 (2026-12-21): 담당 CLI는 종료됐고 최종 구현은 feature/capture-ocr 및 PR #18을 따른다. 통합 백엔드306건/bootJar·프론트179건/lint/typecheck/build·HTTP277조건과 health/HTML을 통과했다. 실제 native3건과 가짜 CLI13건을 구분하며 최종 결과는 ../capture-ocr-validation.md에 기록했다. 모든 프로젝트 컨테이너는 중단했고 볼륨/worktree를 보존했다. 아래 담당 초안 당시 미검증/다음 단계 기록보다 이 통합 결과를 우선한다.

# Checkpoint: capture-native

- Updated (UTC): 2026-12-21T08:15:00Z
- Work item: F07 실제 native OCR 결합 테스트
- Branch: 조회하지 않음 (사용자 지시로 git 생략)
- Worktree: H:/apply-track-capture-native
- Existing commit before this checkpoint: 조회하지 않음

## Progress

`CaptureOcrNativeFlowTests`를 추가했다. 가짜 OCR/parser `@Import`는 없고, `@SpringBootTest`에서 `applytrack.extraction.polling-enabled=false`와 `applytrack.ocr.enabled=true`로 실제 provider를 요구한다. 주입 대상은 `LocalCaptureOcrProvider`이며 `available()==true`와 엔진명을 건너뛰지 않고 단언한다.

흐름은 전용 임시 파일 저장소, `FileOperations` 업로드, `PreparationOperations.addCapture`, 인증 MockMvc 생성/재전송/조회/미리보기다. PNG 성공 후 확인 문항·준비 revision 유지, 캡처 숨김 뒤 같은 키 재전송과 `sourceHidden` 옛 결과, 교체 캡처의 다른 원본 파일과 이전 결과 보존을 검사한다. JPG 토큰 판독, 빈 이미지 `FAILED`/`NO_EXTRACTABLE_TEXT`와 새 키+`retryOf` 재시도, 부분 성공 없음, 다른 소유자 404, 문서 GET/preview의 캡처 작업 거부를 포함한다. 자기 fixture만 FK 순서로 지우고, 이 테스트가 만든 임시 디렉터리만 삭제한다.

합성 이미지는 Java `Graphics2D`와 내장 `SansSerif` 글꼴로 만든다. 문구는 `Support your application` / `Backend Java Spring 2026`이며 글꼴 다운로드는 없다. 미리보기는 대소문자·구두점을 무시한 영어 토큰만 확인한다.

## Validation

사용자 지시로 컴파일·테스트·Docker·네트워크·git을 실행하지 않았다. 미검증 상태를 완료로 쓰지 않는다.

제한:
- 이 작업 폴더에서 `LocalCaptureOcrProvider` 소스는 아직 보이지 않았다. 다른 담당 통합 전에는 이 테스트가 컴파일되지 않는다.
- 내장 SansSerif는 루트가 확인한 Noto 합성 PNG/JPG smoke와 글꼴이 다르다. 토큰 단언이 실패하면 인식 한계이지 가짜 성공으로 바꾸지 않는다.
- 한국어 캡처 정확도, 실제 사용자 이미지, 브라우저 조작은 이 테스트 범위가 아니다.
- 빈 흰 배경에서 Tesseract가 잡음을 읽으면 `NO_EXTRACTABLE_TEXT` 단언이 실패할 수 있다.

## Running commands / sessions

None

## Blockers

실제 `LocalCaptureOcrProvider` 빈이 이 worktree에 통합되어야 테스트가 기동된다. 전역 테스트에서 OCR을 끄는 설정이 추가되면 이 클래스의 `applytrack.ocr.enabled=true`가 그 값을 덮어야 한다.

## Next action

루트가 어댑터 통합 후 전체 백엔드 테스트를 실행하고, 실패 시 토큰/빈 이미지 단언과 실제 OCR 출력을 대조한다.

## Changed files

- backend/src/test/java/com/applytrack/extraction/adapter/CaptureOcrNativeFlowTests.java
- docs/checkpoints/capture-native.md
