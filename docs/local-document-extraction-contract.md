# 로컬 문서 추출 구현 계약 (F07/F08, 2026-12-21)

2026-12-30 미리보기 표시 개선: 기본 '읽기 편하게' 보기는 CSS pre-line/줄 높이1.65로 연속 공백을 접고 줄바꿈을 유지한다. '추출 원문'은 기존 pre-wrap으로 표시한다. 동일 item.text를 사용하며 저장된 원문/검토 상태/입력 데이터는 변경하지 않는다. PDF에서 누락된 공백이나 읽기 순서 복원을 보장하지 않으며 원본 대조 안내를 유지한다. 프론트234개·최종 lint/typecheck/build 및 합성 브라우저의 두 모드 원문 보존/스타일·변경 API0건 검증 PASS.

사용자는 무료 로컬 PDFBox3.0.8/POI6.0.1 도입안을 제시받은 뒤 “다음 진행해”로 구현을 승인했다. [통합 설계](content-extraction-plan.md)의 첫 단위를 구현하며 이 문서가 세부 공통 계약이다. 이번은 DOCUMENT_TEXT만. OCR/캡처 작업 API·AI·외부 전송·Tesseract·새 실행 환경은 추가하지 않고 자동 캡처 판독 false를 유지한다. 기존 원본·문항·준비/지원/전체/초안 revision·제출 참조는 변경하지 않는다.

## 출처·작업·재시도

소유한 정확한 documentVersionId→documentId/fileId와 READY PDF/DOCX를 고정한다. 기존 ownedVersion처럼 숨긴 기본 문서·제출 전용 문서의 과거 버전도 허용한다. 지원 휴지통과 독립된 재사용 문서 자원이다. 버전 없는 단독 fileId는 입력으로 받지 않는다. 원본은 기존 FileOperations.download(owner,fileId)로 열고 파서가 스트림/문서 객체를 닫는다. 원본 경로/SDK 타입을 내부 포트/API에 노출하지 않는다.

새 작업은QUEUED→RUNNING→SUCCEEDED/FAILED. 결과 text·warnings·pageCount/charCount는 성공 후 불변이다. 검토 metadata revision은 초기0, 검토 완료 시에만+1. SUCCEEDED는 완전성/사용자 확인이 아니며 completeness=UNVERIFIED, warnings에는 LAYOUT_UNVERIFIED/OCR_NOT_PERFORMED를 항상 포함한다. 확인은 명시적 사용자의 reviewed=true만 받으며 문항/자기소개서 확인과 다르다.

부모 소유 출처 확인→같은 owner/kind/requestId 조회가 먼저다. 지문은 문서 버전ID와 retryOf(없으면null)의 길이 구분 표준 SHA-256 metadata. 같은 최초 입력 재전송은 현재 job200, 다르면409REQUEST_CONFLICT. 엔진 비활성 검사보다 먼저여서 꺼진 뒤에도 기존 결과를 반환한다. 다른 소유자의 동일 키는 독립이다. 새 작업은202. 같은 버전의 QUEUED/RUNNING이 있으면 새 키409EXTRACTION_IN_PROGRESS. owner별 미종료 최대3(소유자 행 잠금/원자 count), 초과429EXTRACTION_RATE_LIMITED. 새 실행 비활성은503EXTRACTION_UNAVAILABLE/행없음.

실패 재시도는 동일 POST에 새 requestId와 retryOf를 지정한 새 행. retryOf는 같은 소유/정확한 버전의 FAILED여야 한다(다른소유/버전404EXTRACTION_NOT_FOUND, 성공/처리중409INVALID_RETRY). 실패 출력/기존 성공을 덮지 않는다. retryOf 없이 같은 버전 새 요청도 명시적인 새 작업이나 동시 미종료는1개만. 성공 후 검토는 동일 완료 재전송이면 stale revision에도 무변경, 새 확인은 SUCCEEDED/정확 revision 필수. revision overflow409원자거부.

## 워커·운영

기존 backend에서 worker1/poll1초, PostgreSQL 지속 큐. 예약은 소유자 행 잠금 후 count/insert, claim은 FOR UPDATE SKIP LOCKED로 QUEUED 또는 만료 RUNNING 하나 선택. claimToken UUID·claimGeneration+1·attemptCount+1·leaseUntil=now+60초. 정상 파서 soft budget30초라 heartbeat는 첫 단위에서 필요 없다. 완료는 같은토큰/세대/RUNNING/lease>현재서버now에서만 CAS. 만료실행/늦은응답은 버린다. 재시작 회복은 같은 작업 최대3회 claim, 그 이상 FAILED/WORKER_INTERRUPTED. 만료 token 결과는 재할당 전에도 게시 불가. DB 잠금을 파싱 중 유지하지 않는다.

단일 poller 스레드에서 동기 처리·재진입 가드로 원본 파서1개를 보장한다. soft deadline 이후 실패 저장/자원 닫힘을 기다리며 취소되지 않은 파서와 새 파서를 중첩 실행하지 않는다. Future.cancel/lease로 CPU·메모리 hard kill을 보장하지 않는다. 프로세스 간 여러 backend 배포는 이번 실행 범위가 아니며 기본단일Compose backend1개다. 운영 비활성 property applytrack.extraction.enabled=false는 새예약/claim만 중지하고 과거조회/재전송은 허용한다. 테스트에서는 applytrack.extraction.polling-enabled=false로 자동 poll만 끄고 worker.runOnce()를 직접 호출한다(제품 미구성 성공 대체 아님).

Clock 기존빈, 마이크로초서버now 사용. 파서는 Duration budget을 받아 adapter 내부 System.nanoTime 기반 경과 검사. 작업 실패는 안전한 enum 코드만 저장하고 원문/스택/경로 로그 금지. 원본 read/SDK처리 실패가 전체 scheduling을 영구 중단시키지 않게 job단위 처리한다. 완료 응답유실은 같은 token/행 상태 재조회로 성공을 덮어쓰거나 실패로 바꾸지 않는다.

## 파서 공통 포트 (루트 소유)

패키지 com.applytrack.extraction.application.parser:

- DocumentTextParser.engine(String mediaType) → 정확한 `pdfbox-3.0.8` 또는 `poi-6.0.1`, 미지원 ParserFailure(UNSUPPORTED_MEDIA).
- DocumentTextParser.extract(String mediaType, InputStream content, Duration budget) → ParsedDocument(text,Integer pageCount,List<String> warnings). 파서가 입력 스트림도 항상 닫는다.
- ParserFailure.code()는 PDF_PROTECTED/NO_EXTRACTABLE_TEXT/LIMIT_EXCEEDED/PARSE_FAILED/TIMEOUT/UNSUPPORTED_MEDIA. 입력 크기는10MiB+1에서 차단, PDF100페이지, text100000 UTF-16자, DOCX전체해제40MiB/1000entries. 한도/실패일 때 부분본문 성공 반환 없음.

PDFBox3.Loader, PDFTextStripper를 사용하고 PDF 전체이미지 렌더링/추가폰트다운로드 없음. 보호문서 reject, 비밀번호 입력·권한 우회 없음. 문서별 객체·리소스 닫힘, 무텍스트 실패. 혼합/다단텍스트는 원문/경고/UNVERIFIED로 검토 요구, 임의완전성 판정 금지. DOCX XWPF 문단·표의 본문순서, 중첩최대10, 이미지/머리글/각주 완전성 약속 없음. ZIP/외부엔티티/외부관계·포함객체/매크로 실행 금지, POI보호기본값 완화없음. 기본 stdout/log에 사용자 파서본문/경로 노출 금지.

텍스트는 CRLF/CR→LF, 그 외 공백 보존. NUL 등 LF/TAB 외 제어문자 및 비정상 surrogate 거부(PARSE_FAILED). 최대글자수 검사 후 문자열합치기/버퍼증가. POI/PDFBox full loading의 메모리상한은 위 문자수만으로 보장되지 않는다. 실제 버전 의존성과 합성파일 테스트·측정으로 확인한다.

## HTTP·응답 계약

기존 CurrentUser·CSRF/Origin·private/no-store. 새경로 request/response1MiB, 다른 기존한도 변경없음. POST202새행/200동일명령, review200.

- POST `/api/document-versions/{versionId}/extractions` `{requestId,retryOf?:UUID|null}` →ExtractionView.
- GET 같은 collection `?page=0&size=20` →Page<ExtractionView>. 본문제외 DB count/page, created_at DESC/id ASC.
- GET `/api/extractions/{id}` →ExtractionView.
- GET `/api/extractions/{id}/preview?page=0&size=20` →ExtractionPreview. 성공만, 그외409EXTRACTION_NOT_READY.
- POST `/api/extractions/{id}/review` `{revision,reviewed:true}` →ExtractionView. 성공전409EXTRACTION_NOT_SUCCEEDED.

ExtractionView={id,kind:"DOCUMENT_TEXT",documentId,documentVersionId,versionNo,file:FileInfo,status,engine,pipelineVersion:"doc-text-v1",failureCode,retryOf,charCount,pageCount,completeness,warnings,reviewed,revision,reviewedAt,createdAt,startedAt,finishedAt}.
charCount/pageCount/completeness는 성공전null, warnings=[]; DOCX성공 pageCount=null. completeness성공"UNVERIFIED"만. failureCode는FAILED에서만문자열, 그외null. 모든nullable키포함. reviewedAt=reviewed인경우서버시각 그외null. startedAt은claim전null. finishedAt은종료전null. 파일메타데이터/표시명은 예약당시고정. 실제 checksum/경로/token/generation/lease미노출.

ExtractionPreview={extractionId,documentVersionId,completeness:"UNVERIFIED",warnings,items:[{position,text}],page,size,totalElements,totalPages}. 결과원문을서버에서 고정2000 UTF-16자 chunk(서로게이트쌍경계보호)로계산한페이지, position1부터. textmax100000→응답최대약600KiB+metadata로1MiB안. Pagecount는소스PDFpageCount와다른미리보기chunk수. 원문원본을절단해저장하지않는다.

목록 page0~IntegerMax/size1~100, preview size1~50, ASCII숫자·빈/중복/미지쿼리400, UUID엄격. 개별GET/POST는쿼리없음. 오류400INVALID_EXTRACTION,404DOCUMENT_VERSION_NOT_FOUND/EXTRACTION_NOT_FOUND,409위코드+REVISION_CONFLICT/INVALID_RETRY,429/503위코드. 파서실패는작업FAILED+안전한code; 상태조회200, 기존데이터유지.

## V14 물리 구현

루트DDL을따른다. 기존V1~V13불변. 기존document_version에 (id,document_id,owner_id,file_asset_id)유일키를추가하고 새content_extraction의 정확한 source compositeFK로연결한다. job유일(owner_id,kind,request_id), partialunique(owner_id,document_version_id) WHERE status IN QUEUED/RUNNING. owner/정확버전 retryOf복합FK, 결과TEXT(불변)·warnings JSON문자열(TEXT)·claimmetadata·검토revision. 1차는DOCUMENT_TEXT와필수documentversion만허용하고 가상OCRsource컬럼은만들지않는다. 실제OCR도입때동일테이블확장을검토하며 별도UI저장소복제없음.

## 화면·분담·검증

`/document-versions/{versionId}/extractions` 목록/등록·정확한원본파일보기, `/extractions/{id}` 상태·폴링·미리보기chunk페이지·경고·사용자검토·실패재시도. `/documents` 현재/버전, 준비선택의정확버전·초안입력·파일형제출본에서진입링크. 캡처/letter형제출본에버전이없으면링크없음. 기존문서상세API에직접버전GET가없으므로 새 GET `/api/document-versions/{versionId}`는추가하지않고 목록응답또는jobview에서원본정보표시; 최초목록빈상태일때버전UUID와추출요청만표시가능.

POST새키는사용자명령당유지, 네트워크유실/불명서버실패에서초기payload+키재사용, 명시적실패retry새키/retryOf 고정. 지원/버전전환abort·세대·busyreset, 모든await뒤검사, 폴링을겹치지않게하고종료/이탈시중단. 다른작업저장·미리보기조회가사용자검토체크를조용히확인처리하거나초기화하지않음. 검사실패를0건/성공처럼보이지않음. rawtext는React텍스트로만렌더. 완료가AI/문항반영을뜻하지않는문구.

Cursor API: extraction내부/영속/web/worker·테스트(단 application/parser및 adapter/parser 제외). Cursor파서: adapter/parser·해당테스트만. Cursor UI: frontend만. 루트:공통포트·의존성·V14·검토통합·결합/마이그레이션/HTTP·문서/Git. 새로운문서원문/실제개인정보fixture사용금지. API측실제PG동시성/소유/정확버전/lease/재시도/검토·worker수동테스트, 파서측합성PDF/DOCX(한국어포함)/무텍스트/손상/보호/표/출력한도/스트림닫힘, 루트정확버전→실제파서→job저장→미리보기→검토→원본문서숨김/제출본보존을검증한다.
