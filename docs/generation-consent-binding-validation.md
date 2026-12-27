# 전송 대상 동의 검증 (2026-12-27)

상태: 구현·통합 검증 완료. [계약](generation-consent-binding-contract.md)을 따른다. 실제 제공자·SDK·외부 호출·비용은 없다.

통합 브랜치 `feature/generation-consent-binding`, base=`feature/pasted-posting-import`, [초안 PR #23](https://github.com/dongjun1580/apply-track/pull/23).

| 검사 | 결과 |
|---|---|
| 생성 관련 백엔드 |30건 통과. 누락된 이전 body 재조회·명시null/타입/길이 거절·현재 대상 변경409/행 없음·저장 대상 비교 포함 |
| 프론트 |전체218건(실패/취소/스킵0)/lint/typecheck/build 통과. 새/이전 body·그대로 재전송·정책 변경 분류 검사 포함 |
| 전체 백엔드/bootJar |338건, 실패/오류/스킵0. BUILD SUCCESSFUL 5분48초. 관련30건은 전체에 포함 |
| 브라우저 |합성 API 동의 흐름20조건, 기존 붙여넣기11조건 통과. 실제 Chrome에서 화면을 조작하되 생성/로그인 API는 합성 응답으로 대체 |
| 실행 HTTP |생성40+기존 선택/편지35+붙여넣기3=78조건과 readiness/health/홈HTML 통과. 미인증·업무 쓰기 없음 |

누락과 JSON null·문자열 외 타입을 구분하기 위해 두 웹 입력은 JsonNode로 받고 문자열만 내부 포트에 전달한다. 도메인/애플리케이션에는 Jackson 타입을 넣지 않았다. 기존 지문 알고리즘·V16·과거 작업은 유지하며 기대 이름은 기존 저장 컬럼과 별도로 비교한다. 화면 재조회와 명시적 대상 재조회는 세대를 공유해 늦은 응답이 재동의 요구를 되돌리지 않게 했다.

실제 모델 도입안은 [별도 제안](ai-provider-proposal.md)이며 사용자의 제공자·정책·예산 결정 전에는 실제 호출을 연결하지 않는다.

브라우저 검사 `scripts/check-generation-consent-browser.mjs`는 전송 대상 A 표시→409 후 동의/시도 초기화→선택 문서 유지→B 재조회·재동의, 네트워크 실패 뒤 C로 바뀌어도 고정 body/키 그대로 재전송, FAILED/OUTCOME_UNKNOWN 재시도의 현재 대상 사용·세 확인 초기화를 검사했다. `scripts/check-pasted-posting-browser.mjs`의 공통 Chrome/CDP 수명 관리를 재사용하며 기존 직접 실행도11조건으로 확인했다. 실제 모델 호출·실로그인·실제 지원 저장을 통과했다고 주장하지 않는다.

DB는 기존 V16·업무21테이블0행을 확인했다. 새 마이그레이션이나 사용자 데이터 삭제는 없다. 종료 시 두 테스트 프로필/Chrome 프로세스가 남지 않았고 backend/frontend/db를 모두 중단했다. 볼륨/worktree 보존, main 병합·배포 없음.
