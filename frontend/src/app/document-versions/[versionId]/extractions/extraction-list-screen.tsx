"use client";

import Link from "next/link";
import { withDocumentReturn, type DocumentReturn } from "@/lib/document-return";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { koreanError, problemOf, readCsrf, readJson } from "@/lib/browser-api";
import { fileDownloadPath, formatFileSize } from "@/lib/document-response";
import {
  extractionCreateReplayAccepted, extractionCreateStateAfterLoad, isConfirmedExtractionCreateFailure,
  isExtractionCreateSuccessStatus, nextExtractionCreateAttempt, shouldApplyExtractionFetch,
  type ExtractionCreateAttempt,
} from "@/lib/document-extraction-draft";
import {
  apiExtractionCreatePath, apiExtractionListPath, extractionDetailHref, extractionListHref,
  EXTRACTION_LIST_DEFAULTS,
} from "@/lib/document-extraction-query";
import { extractionCreatePayload } from "@/lib/document-extraction-request";
import {
  extractionFailureLabel, extractionStatusLabel, isExtractionPage, isExtractionView,
  type ExtractionView,
} from "@/lib/document-extraction-response";
import { loginReadiness, type LoginReadiness } from "@/lib/login-readiness";

function mutationMessage(status: number, data: unknown, fallback: string): string {
  const problem = problemOf(data);
  if (status === 401) return "로그인이 필요합니다. 기존 읽기 기록은 유지됩니다.";
  if (status === 404) return "이 문서 버전을 찾지 못했습니다.";
  if (status === 409 && problem?.code === "REQUEST_CONFLICT") {
    return "같은 요청으로 다른 내용이 이미 처리되었습니다. 목록을 다시 확인해 주세요.";
  }
  if (status === 409 && problem?.code === "EXTRACTION_IN_PROGRESS") {
    return "이 버전의 읽기가 이미 진행 중입니다. 끝난 뒤 다시 요청해 주세요.";
  }
  if (status === 429) return "진행 중인 읽기가 많아 새 요청을 받지 못했습니다. 잠시 후 다시 시도해 주세요.";
  if (status === 503) return "지금은 새 읽기를 시작할 수 없습니다. 이미 있는 기록은 그대로 볼 수 있습니다.";
  return typeof problem?.detail === "string" ? problem.detail : fallback;
}

const pendingListCreates = new Map<string, ExtractionCreateAttempt>();

export function InvalidExtractionList({ versionId, documentReturn }: {
  versionId: string;
  documentReturn: DocumentReturn | null;
}) {
  return <section className="status-card">
    <p role="alert">목록 페이지 주소가 올바르지 않습니다.</p>
    <p><Link href={withDocumentReturn(extractionListHref(versionId), documentReturn)}>첫 페이지로 이동</Link></p>
  </section>;
}

export default function ExtractionListScreen({
  versionId,
  page,
  loginUrl,
  documentReturn,
}: {
  versionId: string;
  page: number;
  loginUrl: string;
  documentReturn: DocumentReturn | null;
}) {
  const router = useRouter();
  const [login, setLogin] = useState<LoginReadiness | null>(null);
  const [authFailed, setAuthFailed] = useState(false);
  const [authReload, setAuthReload] = useState(0);
  const [items, setItems] = useState<ExtractionView[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [listMessage, setListMessage] = useState("불러오는 중입니다.");
  const [listFailed, setListFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [retryPending, setRetryPending] = useState(false);
  const createAttempt = useRef<ExtractionCreateAttempt | null>(null);
  const generation = useRef(0);
  const loadGeneration = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const loadedVersionId = useRef<string | null>(null);

  const signedIn = login?.kind === "signed-in";
  const source = items[0] ?? null;

  useEffect(() => {
    const abort = new AbortController();
    setLogin(null); setAuthFailed(false);
    async function check() {
      try {
        const [config, session] = await Promise.all([
          fetch("/api/auth/status", { signal: abort.signal, cache: "no-store" }),
          fetch("/api/auth/session", { signal: abort.signal, cache: "no-store" }),
        ]);
        if (abort.signal.aborted) return;
        if (!config.ok) throw new Error("로그인 상태 확인 실패");
        const sessionBody: unknown = session.ok ? await session.json() : null;
        if (abort.signal.aborted) return;
        const configBody: unknown = await config.json();
        if (abort.signal.aborted) return;
        setLogin(loginReadiness(configBody, session.status, sessionBody));
      } catch {
        if (!abort.signal.aborted) setAuthFailed(true);
      }
    }
    void check();
    return () => abort.abort();
  }, [authReload]);

  useEffect(() => {
    const abort = new AbortController();
    const current = ++loadGeneration.current;
    const versionChanged = loadedVersionId.current !== null && loadedVersionId.current !== versionId;
    loadedVersionId.current = versionId;
    const restored = pendingListCreates.get(versionId) ?? null;
    if (versionChanged) {
      generation.current += 1;
      controller.current?.abort();
      setBusy(false);
      createAttempt.current = restored;
      setRetryPending(createAttempt.current !== null);
      setFailed(false);
      setMessage("");
    } else {
      createAttempt.current = extractionCreateStateAfterLoad({
        versionChanged: false, attempt: createAttempt.current ?? restored,
      }).attempt;
      setRetryPending(createAttempt.current !== null);
    }
    setItems([]); setTotalPages(0); setListFailed(false); setListMessage("불러오는 중입니다.");
    async function load() {
      try {
        const response = await fetch(apiExtractionListPath(versionId, { page, size: EXTRACTION_LIST_DEFAULTS.size }), {
          signal: abort.signal, cache: "no-store",
        });
        if (!shouldApplyExtractionFetch({
          generation: current, currentGeneration: loadGeneration.current, aborted: abort.signal.aborted,
        })) return;
        if (!response.ok) {
          throw new Error(response.status === 401
            ? "로그인 후 문서 읽기 기록을 확인할 수 있습니다."
            : response.status === 404 ? "이 문서 버전을 찾지 못했습니다."
            : "읽기 기록을 불러오지 못했습니다.");
        }
        const data: unknown = await response.json();
        if (!shouldApplyExtractionFetch({
          generation: current, currentGeneration: loadGeneration.current, aborted: abort.signal.aborted,
        })) return;
        if (!isExtractionPage(data, versionId) || data.page !== page) {
          throw new Error("읽기 기록 응답을 확인하지 못했습니다.");
        }
        setItems(data.items);
        setTotalPages(data.totalPages);
        setListMessage(data.items.length ? "" : "아직 이 버전의 읽기 기록이 없습니다.");
      } catch (error) {
        if (!shouldApplyExtractionFetch({
          generation: current, currentGeneration: loadGeneration.current, aborted: abort.signal.aborted,
        })) return;
        setListFailed(true);
        setItems([]);
        setTotalPages(0);
        setListMessage(koreanError(error, "읽기 기록을 불러오지 못했습니다."));
      }
    }
    void load();
    return () => abort.abort();
  }, [versionId, page, reload]);

  useEffect(() => () => {
    generation.current += 1;
    loadGeneration.current += 1;
    controller.current?.abort();
  }, [versionId]);

  async function startExtraction() {
    if (busy) return;
    if (!signedIn) {
      setFailed(true); setMessage("로그인 상태를 확인한 뒤 읽기를 요청해 주세요.");
      return;
    }
    const attempt = nextExtractionCreateAttempt(createAttempt.current, versionId, null, () => crypto.randomUUID());
    const payload = attempt ? extractionCreatePayload(attempt.requestId, attempt.retryOf) : null;
    if (!attempt || !payload) {
      setFailed(true); setMessage("읽기 요청을 준비하지 못했습니다.");
      return;
    }
    createAttempt.current = attempt;
    pendingListCreates.set(versionId, attempt);
    setRetryPending(true);
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("문서 내용 읽기를 요청하는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      if (!shouldApplyExtractionFetch({
        generation: current, currentGeneration: generation.current, aborted: abort.signal.aborted,
      })) return;
      const response = await fetch(apiExtractionCreatePath(versionId), {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: JSON.stringify(payload),
      });
      if (!shouldApplyExtractionFetch({
        generation: current, currentGeneration: generation.current, aborted: abort.signal.aborted,
      })) return;
      const data = await readJson(response);
      if (!shouldApplyExtractionFetch({
        generation: current, currentGeneration: generation.current, aborted: abort.signal.aborted,
      })) return;
      const problem = problemOf(data);
      if (!isExtractionCreateSuccessStatus(response.status)) {
        if (isConfirmedExtractionCreateFailure(response.status, problem?.code)) {
          createAttempt.current = null;
          pendingListCreates.delete(versionId);
          setRetryPending(false);
        }
        throw new Error(mutationMessage(response.status, data, "읽기를 시작하지 못했습니다. 기존 기록은 유지됩니다."));
      }
      if (!isExtractionView(data, { documentVersionId: versionId })
        || !extractionCreateReplayAccepted(data, attempt)) {
        throw new Error("읽기 요청 응답을 확인하지 못했습니다. 같은 요청으로 다시 시도해 주세요.");
      }
      createAttempt.current = null;
      pendingListCreates.delete(versionId);
      setRetryPending(false);
      setMessage(response.status === 200
        ? "이전 요청의 현재 상태를 확인했습니다."
        : "읽기 요청을 받았습니다.");
      router.push(withDocumentReturn(extractionDetailHref(data.id), documentReturn));
    } catch (error) {
      if (!shouldApplyExtractionFetch({
        generation: current, currentGeneration: generation.current, aborted: abort.signal.aborted,
      })) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 같은 요청으로 다시 시도해 주세요. 기존 기록은 유지됩니다."));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  const download = source ? fileDownloadPath(source.file.id) : null;

  return <>
    <section aria-label="로그인 상태">
      <p role="status">{authFailed ? "로그인 상태를 확인하지 못했습니다. 다시 확인해 주세요."
        : !login ? "로그인 상태를 확인하는 중입니다."
        : login.kind === "signed-in" ? `${login.displayName}님으로 로그인했습니다.`
        : login.googleConfigured ? "문서 내용을 읽으려면 먼저 로그인해 주세요."
        : "Google 로그인이 아직 준비 중입니다. 준비 후 문서 내용을 읽을 수 있습니다."}</p>
      {authFailed && <button type="button" onClick={() => setAuthReload(value => value + 1)}>로그인 상태 다시 확인</button>}
      {login?.kind === "signed-out" && login.googleConfigured && <p><a href={loginUrl}>Google 계정으로 로그인</a></p>}
    </section>

    <section className="status-card" aria-labelledby="source-heading">
      <h2 id="source-heading">읽을 파일</h2>
      {source ? <>
        <p>버전 {source.versionNo} · {source.file.originalName} · {formatFileSize(source.file.size)}</p>
        {download ? <p><a href={download}>원본 다운로드</a></p> : <p>원본을 내려받을 수 없습니다.</p>}
      </> : <p>아직 읽기 기록이 없어 파일 이름은 표시하지 않습니다. 요청 대상 버전: {versionId}</p>}
      <p className="note">원본 파일과 선택한 버전은 바뀌지 않습니다. 최신 파일로 자동 바꾸지 않습니다.</p>
      <p className="note">배치와 그림 속 글자는 확인되지 않은 상태로 남습니다. 읽은 글은 직접 검토해야 합니다.</p>
      <p>
        <button type="button" disabled={busy || !signedIn} onClick={() => { void startExtraction(); }}>
          {busy ? "요청 중" : retryPending ? "같은 요청 다시 보내기" : "이 버전 내용 읽기"}
        </button>
      </p>
      <p role={failed ? "alert" : "status"} aria-live="polite">{message}</p>
    </section>

    <section aria-labelledby="history-heading">
      <h2 id="history-heading">읽기 기록</h2>
      <p role={listFailed ? "alert" : "status"}>{listMessage}</p>
      {listFailed && <button type="button" onClick={() => setReload(value => value + 1)}>기록 다시 불러오기</button>}
      {!listFailed && items.map(item => <article key={item.id} className="status-card">
        <p>{extractionStatusLabel(item.status)}</p>
        {item.status === "FAILED" && item.failureCode && <p role="alert">{extractionFailureLabel(item.failureCode)}</p>}
        {item.status === "SUCCEEDED" && <p>{item.reviewed ? "검토를 마쳤습니다." : "아직 검토하지 않았습니다."}</p>}
        <p><Link href={withDocumentReturn(extractionDetailHref(item.id), documentReturn)}>결과 보기</Link></p>
      </article>)}
      <nav aria-label="읽기 기록 페이지">
        {page > 0
          ? <Link href={withDocumentReturn(extractionListHref(versionId, page - 1), documentReturn)}>이전</Link>
          : <span>이전</span>}
        <span> {page + 1} 페이지 </span>
        {page + 1 < totalPages
          ? <Link href={withDocumentReturn(extractionListHref(versionId, page + 1), documentReturn)}>다음</Link>
          : <span>다음</span>}
      </nav>
    </section>
  </>;
}
