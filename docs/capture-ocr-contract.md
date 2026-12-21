# 캡처 OCR 첫 구현 계약

2026-12-21. 사용자가 [도입안](capture-ocr-adoption-plan.md)을 승인해 구현을 시작했다. 실제 검증 결과는 인수인계에 기록한다.

- 기존 backend 이미지 안의 Tesseract5.5.6 CLI, 고정 tessdata_fast kor+eng. 기존 Java/DB/Next 버전과 Compose 서비스는 유지한다.
- `content_extraction`과 단일 worker, 소유자당 미종료 3개, lease60초/최대3claim을 문서·캡처가 공유한다. V14를 유지하고 V15에서 출처 XOR·정확 파일·같은 지원·소유자 FK를 확장한다. 기존 문서 응답은 바꾸지 않는다.
- 캡처 전용 경로는 `/api/applications/{appId}/preparation` 아래 POST `/captures/{captureId}/extractions`, GET `/extractions?captureId=&page=&size=`, GET `/extractions/{id}`, GET `/extractions/{id}/preview`다. 요청은 `{requestId,retryOf?}`, 새 작업202/동일 명령200. 소유권·부모 휴지통 검사는 재전송보다 먼저, 동일 명령 반환은 제공자 가용성·현재 숨김/제출 상태보다 먼저다.
- 새 작업은 활성 PREPARING 지원·활성 캡처·소유 READY 원본만 받는다. 숨김/지원 완료의 과거 결과는 읽을 수 있고, 휴지통은404다. 새 claim 시 부모 휴지통이면 SOURCE_UNAVAILABLE 실패, 이미 실행 중인 결과는 이력으로 저장할 수 있다.
- 성공 결과는 불변 OCR 원문과 2000 UTF-16자 단위 미리보기다. **첫 구현에서는 의미에 따른 문항 후보 JSON 생성을 보류**한다. 문항 경계·제한값을 추측하는 대신 사용자가 원문 일부를 편집해 로컬 문항 초안에 추가한다. 작업+미리보기 위치로 출처를 식별한다. 기존 설계의 후보 단계는 이 수동 편집으로 좁혔다.
- 문항 추가는 미확인·제한 null/UNKNOWN이고 새 UUID는 해당 추가 시 한 번 만든다. 저장은 기존 PUT questions와 preparation revision을 사용한다. 자동 절단·문항 분할·중복 제거·자동 저장·자동 확인은 없다. 문구5000자/총30개 한도를 안내하고 수동 초안을 늦은 폴링이 덮지 않는다.
- OCR 입력은 업로드10MiB/4000만화소와 별도로 1200만화소/긴 변6000px를 검사한다. 프로세스 출력100000 UTF-16자·바이트 상한·최대30초, 동시1개·OMP1. 강제 종료와 자손 종료를 확인하기 전 다음 프로세스를 시작하지 않는다. JVM/컨테이너 전체 메모리 격리를 뜻하지 않는다.
- 가용성은 설정뿐 아니라 CLI 버전·kor/eng 모델과 실제 어댑터 연결로 판단한다. 미구성503/새 행 없음과 문항 직접 입력 경로를 유지한다. 단위/가짜 실행파일 검사와 실제 native OCR 판독 결과는 구분한다.
