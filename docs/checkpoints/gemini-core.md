# Gemini core 체크포인트

- 브랜치: `feature/gemini-core` (원격 push 완료).
- 공통 타입 `cdfa1fd`, 한국어 안내 복구 `803e39a`, 핵심 구현 `13b223d`, 테스트/실패코드 `ba30303`, 프롬프트/출처 테스트 `b4ee5ef`.
- 검토 전송문을 HTTP 입력·지문·작업 스냅샷·조회 응답에 연결했다. 기존 nullable 미제공 요청의 지문과 생성자는 유지한다. 기존 요청 재조회는 현재 공급자 정책 검사보다 먼저 수행한다.
- 개인정보 패턴과 미확인·빈 문자열·길이·NUL을 거절하며 오류에 원문을 넣지 않는다. Gemini 정책은 사용할 수 없는 상태에서도 capability에 제공한다.
- V18은 nullable 전송문, 정책 필수 조건, 불변 trigger와 QUOTA_EXCEEDED 허용을 추가한다. 기존 마이그레이션과 원본 문서는 수정하지 않았다.
- 검토 전송문이 있는 작업의 프롬프트 로드는 추출 원문을 조회하지 않는다. sources는 빈 목록이고 worker는 검토문에서 RESUME/COVER_LETTER 출처를 허용한다.
- 검증: `git diff --check` 통과. 테스트와 빌드는 공유 DB 접근 방지를 위해 실행하지 않았다. 개인정보·지문 단위 테스트, PG 불변성/검토 프롬프트 테스트, worker RESUME 성공 테스트를 추가했으며 통합 담당의 Docker 실행이 필요하다.
- 남은 검증: 실제 PG에서 기존 원본 보존·재조회 및 추출 원문 SQL 미호출 spy·전체 worker 성공 경로 통합 검증. 실제 외부 모델 호출/키/환경 설정 접근은 없었다.
- Cursor는 기본 WSL 배포판 VHDX 오류 후 Debian에서 실행했으나 수정 없이 종료했다. 이후 native 구현했다. 실행 중 프로세스 없음.

통합 최종: 원본4테이블 보존·검토문만 전달·worker 성공·공급자 비활성 재조회200/변경409의 실제 PG 통합 테스트를 추가하고 요청 JSON 조립 오류를 수정해 PASS했다. 미설정503 순서도 복구했다. 전체 실행/후속60개 범위는 docs/gemini-reviewed-transmission-validation.md를 따른다.
