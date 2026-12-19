# Checkpoint: integration

- Updated (UTC): 2026-12-19T00:39:44Z
- Work item: F01/F02
- Branch: feature/application-domain
- Worktree: H:/apply-track
- Existing commit before this checkpoint: 1e78c01

## Progress

지원 상태·휴지통·마감일 도메인과 검증 문서를 커밋·push했고 초안 PR #2를 생성했다. base는 선행 PR #1의 chore/project-foundation.

## Validation

도메인 테스트 11건 실패/오류 0, bootJar 성공. 문서 12개·로컬 링크 59개와 순수 Java import 확인. API·업무 DB·로그인·공고 추출 미구현.

## Running commands / sessions

없음. 테스트 세션 81633 완료. 세 서비스는 중지 상태.

## Blockers

서비스 로그인 방식과 최초 공고 사이트/주소 응답 대기. PR #1·#2는 미병합.

## Next action

사용자 선택에 맞춰 소유권·등록 재전송·첫 스키마/마이그레이션과 웹/영속성 어댑터 구현

## Changes before this checkpoint write

-  M docs/project-context.md
