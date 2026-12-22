# 캡처 판독 이력 조회 계약

2026-12-22. 기존 OCR의 숨긴 출처 이력은 API로 보존했지만 화면에서 다시 찾을 수 없었다. 지원별 이력 목록과 읽기 전용 화면으로 이 진입점을 추가한다. 구현·검증의 최종 상태는 인수인계를 따른다.

- 새 GET `/api/applications/{applicationId}/preparation/capture-history?page=0&size=20`. page는0~2147483647, size는1~100, 기본20. 빈 값·중복·미허용 조건은400이다.
- 응답은 기존 페이지 형식 `{items,page,size,totalElements,totalPages}`이며 항목은 `{captureId,position,file,sourceHidden,createdAt}`다. `file`은 기존 PNG/JPEG FileInfo다. 캡처 순번은 누적된 과거 순번일 수 있어20으로 제한하지 않는다.
- 같은 소유자·지원·원본 파일의 QUESTION_CAPTURE 작업이 한 번이라도 있는 캡처만 조회한다. 같은 캡처에 여러 작업이 있어도 한 항목이며, 활성·숨김 출처와 대기/실패/성공 작업을 포함한다. 캡처 생성 시각 내림차순/ID 오름차순, 긴 OCR 원문은 조회하지 않는다.
- 타인·미존재·휴지통 지원은404다. 지원 완료·엔진 미구성/비활성에서도 기존 이력을 읽을 수 있다. 캡처 복구·새 작업·재시도·문항/지원 revision 변경은 없다.
- 화면 `/applications/{id}/preparation/capture-history`에서 파일·숨김 표시와 작업 목록/원문을 확인한다. 지원 상세·준비 화면에 진입 링크를 둔다. 기존 캡처 패널은 이 화면에서 읽기 전용이며 새 판독·재시도·문항 추가를 제공하지 않는다. 다운로드는 기존 인증된 파일 경로를 사용한다.
- 기존 준비 화면의 수정 흐름·문서/캡처 작업 API와 데이터 모델을 재사용한다. 마이그레이션·새 실행 환경·의존성 추가는 없다. 새 API와 화면의 범위·응답·권한 검증은 기존 OCR/문서 흐름과 함께 확인한다.

구현·검증 완료: [최종 결과](capture-history-validation.md), [PR #19](https://github.com/dongjun1580/apply-track/pull/19). 실제 로그인 브라우저 조작은 미검증이다.
