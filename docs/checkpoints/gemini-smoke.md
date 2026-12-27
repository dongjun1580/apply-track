# Gemini smoke 담당 체크포인트

- 작업: F08 API 단독 수동 실행기
- 브랜치/폴더: feature/gemini-smoke-runner / H:/apply-track-gemini-smoke
- 범위: scripts/check-gemini-api.py, docs/gemini-api-smoke.md, 본 기록
- Cursor: 제한된 프로젝트 문맥으로 구현 위임 중. 개인 키트/비밀 설정 전달 없음.
- 실제 API 호출, 로컬 비밀 파일 읽기, 앱 실행 없음.
- 다음: 초안 검토 및 구문 확인 후 통합 담당에게 전달. 오프라인 동작 테스트는 통합 담당 소유.
- Cursor 초안을 회수한 뒤 통합 계약(환경 우선순위·정확한 차단 이유·사전 fixture 검증·경로 제한·결과 파일 보존·응답 불명)을 직접 보완했다.
- 검증: python -m py_compile 및 git diff --check 성공. main 실행/실제 네트워크 호출 없음. 행동 테스트는 아직 통합 담당 실행 전.
- Cursor 프로세스 종료. 다음: 통합 담당 오프라인 계약 테스트 후 수정.
- 후속 수정: 런타임 root .env 3항목 읽기 복원, 환경값 우선 적용, 실제 transport 직전부터 generationRequested=true, 기존 시도는 ALREADY_ATTEMPTED 상태로 반환.
- 검증: 통합 담당의 합성 임시폴더/가짜 transport 오프라인 unittest 12개 PASS(0.217초). 실제 workspace .env/main 실행/네트워크 없음. 테스트 파일은 담당 범위 밖이므로 커밋하지 않는다.
