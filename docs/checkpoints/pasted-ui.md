# 붙여넣기 화면 작업 체크포인트

- 2026-12-27, `/mnt/h/apply-track-pasted-ui`. 계약 `docs/pasted-posting-contract.md` 기준 UI 담당.
- 구현한 파일:
  - `frontend/src/app/applications/new/posting-review.tsx`
  - `frontend/src/app/applications/new/pasted-posting-panel.tsx`
  - `frontend/src/lib/pasted-posting-draft.ts`
  - `frontend/tests/pasted-posting-draft.test.mjs`
- 파서 `frontend/src/lib/pasted-posting.ts`는 다른 담당 소유이며 작성하지 않았다. 현재 워크스페이스에 파서 파일이 없다.
- 화면: 로컬 본문 입력(최대 20000자), 명시적 후보 미리보기, 필드별 선택 반영, 빈 기존 값만 기본 선택, 원문 확인 체크, 기존 값 덮어쓰기 확인. 없거나 UNKNOWN인 후보는 현재 값을 유지하고 상세 업무 후보는 본문 전체를 사용한다. 메모·출처 주소는 반영 시 유지한다.
- 부모는 본문 변경·미리보기·반영 때 진행 중 주소 조회를 무효화한다. 미반영 붙여넣기도 미저장 이탈 안내에 포함한다. 저장 중에는 붙여넣기 입력을 막는다. 기존 주소 조회·직접 입력·로그인·저장 흐름은 유지한다. 외부 호출·새 백엔드·저장소·로그·HTML 실행은 없다.
- 헬퍼 테스트는 선택 병합·빈 후보/UNKNOWN 보존·덮어쓰기 확인·오래된 미리보기 거부를 다룬다.
- 테스트·lint·typecheck·build·브라우저·Git은 실행하지 않았다. **미검증**.
- 다음: 파서 파일이 생긴 뒤 통합 담당이 헬퍼 테스트와 기존 저장 흐름을 검증한다.
