통합 검증 갱신 (2026-12-21): 담당 CLI는 종료됐고 최종 구현은 feature/capture-ocr 및 PR #18을 따른다. 통합 백엔드306건/bootJar·프론트179건/lint/typecheck/build·HTTP277조건과 health/HTML을 통과했다. 실제 native3건과 가짜 CLI13건을 구분하며 최종 결과는 ../capture-ocr-validation.md에 기록했다. 모든 프로젝트 컨테이너는 중단했고 볼륨/worktree를 보존했다. 아래 담당 초안 당시 미검증/다음 단계 기록보다 이 통합 결과를 우선한다.

# Checkpoint: ocr-cleanup

- Updated (UTC): 2026-12-21T08:35:00Z
- Work item: F07 `LocalCaptureOcrProvider` 프로세스 트리 정리 후 재사용 플래그 수정
- Branch: 조회하지 않음 (작업 지시로 git 생략)
- Worktree: H:/apply-track-ocr-cleanup-fix
- Existing commit before this checkpoint: 조회하지 않음

## Progress

루트 증거: focused 가짜 CLI 11건 통과 후 전체에서 `killsRetainedDescendantAfterParentExitsOnTerm` 211행 `available()` false, `timesOutHangingProcessAndDescendantsThenAllowsNextCall` 188행 다음 extract `PARSE_FAILED`. 그 전 parent/child/grandchild PID 사망 단언은 통과.

원인: `terminate`/`confirmIdle`/`runNative finally`가 한 번의 유예가 끝나는 즉시 `unusable=true`를 고정했다. TERM을 무시하는 자식이 손자를 다시 만들거나, 중간 대기 직후 핸들이 잠깐 살아 있으면 영구 불가가 남았다. 이후 catch/`confirmIdle` 재정리로 PID는 죽었지만 `available()`와 다음 extract는 막혔다.

수정: 프로세스 트리·drain 정리를 `TERMINATION_GRACE` 한 기한으로 모았다. 정리 중에는 보존 핸들을 다시 찍고 bottom-up TERM 후 KILL하며 root wait를 유지한다. `unusable`은 extract/`probeReady`의 최종 확인에서 프로세스나 drain이 아직 확인되지 않을 때만 켠다. 최종 확인에서 모두 종료되면 핸들을 비우고 재사용을 허용한다. 확인되지 않은 잔존은 핸들·drain 참조를 유지한 채 영구 불가로 두고 다음 프로세스와 겹치지 않는다. 고정 argv, 입출력 한도, readiness 캐시 빠른 경로, 원문 로그 금지는 유지했다. 테스트 기대값과 자손 단언은 바꾸지 않았다.

## Validation

미실행. 작업 지시로 test/build/docker/git/network를 하지 않음. 수정본 focused/full 재실행은 루트 담당이며, 이 기록을 통과로 쓰지 않음.

## Running commands / sessions

None

## Blockers

None

## Next action

루트가 이 worktree 수정을 통합한 뒤 `LocalCaptureOcrProviderTests` focused와 전체 백엔드 회귀를 다시 실행한다.

## Changes before this checkpoint write

- backend/src/main/java/com/applytrack/extraction/adapter/ocr/LocalCaptureOcrProvider.java
- backend/src/main/java/com/applytrack/extraction/adapter/ocr/OcrLimits.java
- docs/checkpoints/ocr-cleanup.md
