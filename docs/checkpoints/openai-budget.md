# OpenAI 예산 담당 체크포인트

2026-12-27: 공통 과금/예산 타입, GenerationBudgetService/GenerationBudgetStore/JdbcGenerationBudgetStore, V17, 동적 정책 비교, capability 예산, worker 안전 실패 처리를 구현했다. 월별 UTC 전역 잠금, 작업별 단일 예약, HELD 유지, 원래 월 정산, 초과 정산 차단, 복합 FK와 불변 가격 스냅샷 trigger를 포함한다.

Cursor 최초 명령의 인자 전달 오류로 두 초안 실행이 겹쳤다. 두 프로세스를 모두 중단하고 중복 출력 포트/어댑터를 제거했다. 네이티브 검토에서 중복 catch와 중복 validator를 제거하고 JDBC와 V17의 누락 컬럼을 맞췄다. 현재 실행 중인 담당 CLI는 없다.

검증: git diff --check 확인. 빌드/테스트/실제 PostgreSQL/유료 API는 실행하지 않았다. 고정 요금/usage 범위/blocked 표시 단위 테스트 3개를 추가했으나 실행 전이다. 실제 PG 동시성/예약/정산/기존 행 보존 검증은 아직 필요하며 통합 담당에게 전달했다. 완료나 통과로 간주하지 않는다.

다음: 통합 담당 컴파일 결과 수정, PG fixture 기반 동시성/정산/불변 제약 검증, 전체 기존 테스트 회귀 확인. 설정 파일은 통합 담당 소유다.

통합 최종 확인: 정책3개와 PG7개(예산6+비활성 capability1)를 실제 PG에서 실행해 모두 통과했다. V17 독립 보존 probe도 PASS/ROLLBACK했다. 전체 범위와 최초 테스트 기대값 오류는 docs/openai-letter-validation.md를 따른다. 실행 중 CLI 없음.
