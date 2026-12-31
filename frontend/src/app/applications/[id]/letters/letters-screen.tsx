"use client";

import Link, { useApplicationHref } from "@/app/applications/application-link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { koreanError, problemOf, readCsrf, readJson } from "@/lib/browser-api";
import { loginReadiness, type LoginReadiness } from "@/lib/login-readiness";
import {
  canStartOrRetryManualLetterCreate, createBlockedReason, letterStatusLabel, nextLetterCreateAttempt,
  type LetterCreateAttempt,
} from "@/lib/letter-draft";
import { letterCreatePayload } from "@/lib/letter-request";
import { isCreatedManualLetterView, isLetterSummaryPage, type LetterSummary } from "@/lib/letter-response";
import { isPreparationView, type PreparationView } from "@/lib/preparation-response";

const PAGE_SIZE = 20;

function mutationMessage(status: number, data: unknown, fallback: string): string {
  const problem = problemOf(data);
  if (status === 401) return "로그인이 필요합니다.";
  if (status === 404) return "지원 정보를 찾지 못했습니다.";
  if (status === 409 && problem?.code === "REVISION_CONFLICT") {
    return "준비 내용이 바뀌어 초안을 만들지 못했습니다. 최신 준비 내용을 다시 확인해 주세요.";
  }
  if (status === 409 && problem?.code === "PREPARATION_CLOSED") {
    return "지원 완료된 지원에서는 새 초안을 만들 수 없습니다.";
  }
  if (status === 409 && problem?.code === "QUESTIONS_NOT_CONFIRMED") {
    return "문항을 모두 확인한 뒤에만 직접 작성 초안을 만들 수 있습니다.";
  }
  if (status === 409 && problem?.code === "REQUEST_CONFLICT") {
    return "같은 요청으로 다른 내용이 이미 처리되었습니다. 목록을 다시 확인해 주세요.";
  }
  return typeof problem?.detail === "string" ? problem.detail : fallback;
}

export default function LettersScreen({
  applicationId,
  loginUrl,
}: {
  applicationId: string;
  loginUrl: string;
}) {
  const router = useRouter();
  const applicationHref = useApplicationHref();
  const [login, setLogin] = useState<LoginReadiness | null>(null);
  const [authFailed, setAuthFailed] = useState(false);
  const [authReload, setAuthReload] = useState(0);
  const [preparation, setPreparation] = useState<PreparationView | null>(null);
  const [items, setItems] = useState<LetterSummary[]>([]);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [reload, setReload] = useState(0);
  const [loadMessage, setLoadMessage] = useState("불러오는 중입니다.");
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [createRetry, setCreateRetry] = useState(false);
  const createAttempt = useRef<LetterCreateAttempt | null>(null);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const loadGeneration = useRef(0);
  const loadedApplicationId = useRef(applicationId);

  const signedIn = login?.kind === "signed-in";
  const blocked = createBlockedReason(preparation);
  const canSubmitCreate = canStartOrRetryManualLetterCreate(preparation, createRetry);

  useEffect(() => {
    const abort = new AbortController();
    setLogin(null); setAuthFailed(false);
    async function check() {
      try {
        const [config, session] = await Promise.all([
          fetch("/api/auth/status", { signal: abort.signal, cache: "no-store" }),
          fetch("/api/auth/session", { signal: abort.signal, cache: "no-store" }),
        ]);
        if (!config.ok) throw new Error("로그인 상태 확인 실패");
        const state = loginReadiness(await config.json(), session.status, session.ok ? await session.json() : null);
        if (!abort.signal.aborted) setLogin(state);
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
    if (loadedApplicationId.current !== applicationId) {
      loadedApplicationId.current = applicationId;
      createAttempt.current = null;
      setCreateRetry(false);
      setPreparation(null); setItems([]); setLoadFailed(false); setTotalPages(0);
      setLoadMessage("불러오는 중입니다.");
      if (page !== 0) {
        setPage(0);
        return () => abort.abort();
      }
    }
    setPreparation(null); setItems([]); setLoadFailed(false); setTotalPages(0);
    setLoadMessage("불러오는 중입니다.");
    async function load() {
      try {
        const [preparationResponse, lettersResponse] = await Promise.all([
          fetch(`/api/applications/${applicationId}/preparation`, { signal: abort.signal, cache: "no-store" }),
          fetch(`/api/applications/${applicationId}/letters?page=${page}&size=${PAGE_SIZE}`, {
            signal: abort.signal, cache: "no-store",
          }),
        ]);
        if (!preparationResponse.ok) {
          throw new Error(preparationResponse.status === 401 ? "로그인 후 초안 목록을 확인할 수 있습니다."
            : preparationResponse.status === 404 ? "지원 정보를 찾지 못했습니다."
            : "준비 내용을 불러오지 못했습니다.");
        }
        if (!lettersResponse.ok) {
          throw new Error(lettersResponse.status === 401 ? "로그인 후 초안 목록을 확인할 수 있습니다."
            : lettersResponse.status === 404 ? "지원 정보를 찾지 못했습니다."
            : "초안 목록을 불러오지 못했습니다.");
        }
        const preparationData: unknown = await preparationResponse.json();
        const lettersData: unknown = await lettersResponse.json();
        if (abort.signal.aborted || current !== loadGeneration.current) return;
        if (!isPreparationView(preparationData, applicationId)) throw new Error("준비 응답을 확인하지 못했습니다.");
        if (!isLetterSummaryPage(lettersData, applicationId) || lettersData.page !== page) {
          throw new Error("초안 목록 응답을 확인하지 못했습니다.");
        }
        setPreparation(preparationData);
        setItems(lettersData.items);
        setTotalPages(lettersData.totalPages);
        setLoadMessage(lettersData.items.length ? "" : "저장한 직접 작성 초안이 없습니다.");
      } catch (error) {
        if (!abort.signal.aborted && current === loadGeneration.current) {
          setLoadFailed(true);
          setLoadMessage(koreanError(error, "초안 목록을 불러오지 못했습니다."));
        }
      }
    }
    void load();
    return () => abort.abort();
  }, [applicationId, page, reload]);

  useEffect(() => () => {
    generation.current += 1;
    loadGeneration.current += 1;
    controller.current?.abort();
  }, [applicationId]);

  async function createDraft() {
    if (busy) return;
    if (!signedIn) {
      setFailed(true); setMessage("로그인 상태를 확인한 뒤 초안을 만들어 주세요.");
      return;
    }
    if (!preparation || !canStartOrRetryManualLetterCreate(preparation, createAttempt.current !== null)) {
      setFailed(true); setMessage(blocked ?? "직접 작성 초안을 만들 수 없습니다.");
      return;
    }
    createAttempt.current = nextLetterCreateAttempt(
      createAttempt.current, preparation.revision, () => crypto.randomUUID(),
    );
    setCreateRetry(true);
    const payload = letterCreatePayload(createAttempt.current.requestId, createAttempt.current.preparationRevision);
    if (!payload) {
      setFailed(true); setMessage("초안 생성 요청을 준비하지 못했습니다.");
      return;
    }
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("직접 작성 초안을 만드는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(`/api/applications/${applicationId}/letters`, {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: JSON.stringify(payload),
      });
      const data = await readJson(response);
      if (current !== generation.current) return;
      if (response.status === 409 && ["REVISION_CONFLICT", "QUESTIONS_NOT_CONFIRMED", "PREPARATION_CLOSED"]
        .includes(String(problemOf(data)?.code))) {
        // These responses confirm that this command did not create a draft.
        createAttempt.current = null;
        setCreateRetry(false);
      }
      if (!response.ok) throw new Error(mutationMessage(response.status, data, "직접 작성 초안을 만들지 못했습니다."));
      if (response.status !== 201 || data === false || !isCreatedManualLetterView(data, applicationId)) {
        throw new Error("초안 생성 응답을 확인하지 못했습니다. 같은 요청으로 다시 시도해 주세요.");
      }
      createAttempt.current = null;
      setCreateRetry(false);
      router.push(applicationHref(`/applications/${applicationId}/letters/${data.id}`));
    } catch (error) {
      if (current !== generation.current || abort.signal.aborted) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 같은 요청으로 다시 시도해 주세요."));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  return <>
    <section aria-label="로그인 상태">
      <p role="status">{authFailed ? "로그인 상태를 확인하지 못했습니다. 다시 확인해 주세요."
        : !login ? "로그인 상태를 확인하는 중입니다."
        : login.kind === "signed-in" ? `${login.displayName}님으로 로그인했습니다.`
        : login.googleConfigured ? "초안을 만들려면 먼저 로그인해 주세요."
        : "Google 로그인이 아직 준비 중입니다. 준비 후 초안을 만들 수 있습니다."}</p>
      {authFailed && <button type="button" onClick={() => setAuthReload(value => value + 1)}>로그인 상태 다시 확인</button>}
      {login?.kind === "signed-out" && login.googleConfigured && <p><a href={loginUrl}>Google 계정으로 로그인</a></p>}
    </section>

    <p className="note">빈 답변의 직접 작성 초안을 만들 수 있습니다. AI 수정안은 <Link href={`/applications/${applicationId}/letter-generations`}>수정안 생성</Link>에서 요청하고, 검토한 뒤에만 새 초안으로 가져옵니다.</p>
    <p role={loadFailed ? "alert" : "status"}>{loadMessage}</p>
    {loadFailed && <button type="button" onClick={() => setReload(value => value + 1)}>초안 목록 다시 불러오기</button>}

    {preparation && <>
      <p>{preparation.submissionStatus === "PREPARING" ? "준비 중" : "지원 완료"} · 준비 저장 번호 {preparation.revision}</p>
      {blocked && !createRetry && <p className="note">{blocked}</p>}
      {createRetry && <p className="note">이전 생성 요청이 끝나지 않았습니다. 같은 요청으로 다시 시도해 주세요.</p>}
      <p>
        <button type="button" disabled={busy || !signedIn || !canSubmitCreate} onClick={() => { void createDraft(); }}>
          {busy ? "만드는 중" : createRetry ? "같은 요청으로 다시 만들기" : "직접 작성 초안 만들기"}
        </button>
      </p>
    </>}

    {items.map(item => <article key={item.id} className="status-card">
      <h2><Link href={`/applications/${applicationId}/letters/${item.id}`}>{letterStatusLabel(item.status, item.origin)}</Link></h2>
      <p>문항 {item.questionCount}개 · 선택 문서 {item.inputCount}개 · 저장 번호 {item.revision}</p>
      {item.parentLetterId && <p className="note">확정본에서 만든 초안입니다.</p>}
      {item.status === "CONFIRMED" && <p className="note">확정 시각 {item.confirmedAt}</p>}
      <p className="note">만든 시각 {item.createdAt}</p>
    </article>)}
    <nav aria-label="초안 페이지">
      <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>이전</button>
      <span> {page + 1} 페이지 </span>
      <button type="button" disabled={page + 1 >= totalPages} onClick={() => setPage(page + 1)}>다음</button>
    </nav>
    <p role={failed ? "alert" : "status"} aria-live="polite">{message}</p>
  </>;
}
