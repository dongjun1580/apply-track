"use client";

import Link, { useApplicationHref } from "@/app/applications/application-link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  applyLoadedApplication, confirmDiscardUnsavedApplicationEdit, isApplicationEditDirty,
  retryApplicationEditBody, shouldApplyApplicationEditFetch, shouldClearApplicationEditOnLoad,
} from "@/lib/application-edit-draft";
import {
  MAX_COMPANY_NAME, MAX_LONG_TEXT, MAX_MEMO, MAX_POSTING_TITLE, MAX_SOURCE_URL,
  applicationEditPayload, editResponseMatches, type ApplicationEditDraft,
} from "@/lib/application-edit-request";
import { isApplication, type ApplicationDetail } from "@/lib/application-response";
import { koreanError, problemOf, readCsrf, readJson } from "@/lib/browser-api";
import { loginReadiness, type LoginReadiness } from "@/lib/login-readiness";

const emptyDraft: ApplicationEditDraft = {
  companyName: "", postingTitle: "", sourceUrl: "", jobDescription: "", qualifications: "", memo: "",
  kind: "UNKNOWN", date: "", closesAt: "",
};

function mutationMessage(status: number, data: unknown, fallback: string): string {
  const problem = problemOf(data);
  if (status === 401) return "로그인이 필요합니다. 작성 중인 내용은 유지됩니다.";
  if (status === 404) return "지원 정보를 찾지 못했습니다. 작성 중인 내용은 유지됩니다.";
  if (status === 409 && problem?.code === "REVISION_CONFLICT") {
    return "다른 변경이 있어 저장하지 못했습니다. 작성 중인 내용과 기준 버전은 유지됩니다. 최신 내용을 다시 확인해 주세요.";
  }
  if (status === 400 && problem?.code === "INVALID_APPLICATION") {
    return "입력한 지원 정보와 마감 형식을 확인해 주세요. 작성 중인 내용은 유지됩니다.";
  }
  return typeof problem?.detail === "string" ? problem.detail : fallback;
}

export default function ApplicationEditForm({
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
  const [view, setView] = useState<ApplicationDetail | null>(null);
  const [draft, setDraft] = useState<ApplicationEditDraft>(emptyDraft);
  const [revision, setRevision] = useState(0);
  const [loadMessage, setLoadMessage] = useState("불러오는 중입니다.");
  const [loadFailed, setLoadFailed] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [reload, setReload] = useState(0);
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [reloading, setReloading] = useState(false);
  const saveAttempt = useRef<string | null>(null);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const loadGeneration = useRef(0);
  const dirtyRef = useRef(false);
  const viewRef = useRef<ApplicationDetail | null>(null);
  const loadedApplicationId = useRef<string | null>(null);
  const explicitReload = useRef(false);

  const dirty = view ? isApplicationEditDirty(draft, view) : false;
  const signedIn = login?.kind === "signed-in";
  dirtyRef.current = dirty;
  viewRef.current = view;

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
    const identityChanged = loadedApplicationId.current !== null && loadedApplicationId.current !== applicationId;
    const firstLoad = loadedApplicationId.current === null;
    loadedApplicationId.current = applicationId;
    if (identityChanged) {
      dirtyRef.current = false;
      saveAttempt.current = null;
      explicitReload.current = false;
      generation.current += 1;
      controller.current?.abort();
      setBusy(false);
      setFailed(false);
      setMessage("");
      setConflict(false);
    }
    const clearEditor = shouldClearApplicationEditOnLoad(viewRef.current !== null, identityChanged || firstLoad);
    if (clearEditor) {
      setView(null); setDraft(emptyDraft); setRevision(0); setLoadFailed(false); setNotFound(false);
      setLoadMessage("불러오는 중입니다."); setConflict(false); setMessage("");
    } else {
      setLoadFailed(false); setNotFound(false);
      setLoadMessage("최신 지원 내용을 불러오는 중입니다. 작성 중인 내용은 유지됩니다.");
    }
    setReloading(true);
    async function load() {
      try {
        const response = await fetch(`/api/applications/${applicationId}`, {
          signal: abort.signal, cache: "no-store",
        });
        if (!response.ok) {
          if (response.status === 404) {
            if (!abort.signal.aborted && current === loadGeneration.current) {
              explicitReload.current = false;
              setNotFound(true);
              setLoadFailed(true);
              setLoadMessage(clearEditor
                ? "지원 정보를 찾지 못했습니다."
                : "지원 정보를 찾지 못했습니다. 작성 중인 내용은 유지됩니다.");
            }
            return;
          }
          throw new Error(response.status === 401
            ? "로그인 후 지원 내용을 수정할 수 있습니다."
            : "지원 내용을 불러오지 못했습니다.");
        }
        const data: unknown = await response.json();
        if (!shouldApplyApplicationEditFetch({
          dirty: dirtyRef.current,
          explicitReload: explicitReload.current || clearEditor,
          generation: current,
          currentGeneration: loadGeneration.current,
          aborted: abort.signal.aborted,
        })) return;
        if (!isApplication(data) || data.id !== applicationId) {
          throw new Error("지원 응답을 확인하지 못했습니다.");
        }
        const loaded = applyLoadedApplication(data);
        dirtyRef.current = false;
        explicitReload.current = false;
        saveAttempt.current = null;
        setView(loaded.view);
        setDraft(loaded.draft);
        setRevision(loaded.revision);
        setLoadMessage("");
        setLoadFailed(false);
        setConflict(false);
      } catch (error) {
        if (!abort.signal.aborted && current === loadGeneration.current) {
          explicitReload.current = false;
          setLoadFailed(true);
          const text = koreanError(error, "지원 내용을 불러오지 못했습니다.");
          setLoadMessage(!clearEditor && !text.includes("유지")
            ? `${text} 작성 중인 내용은 유지됩니다.`
            : text);
        }
      } finally {
        if (current === loadGeneration.current) setReloading(false);
      }
    }
    void load();
    return () => abort.abort();
  }, [applicationId, reload]);

  useEffect(() => {
    function warn(event: BeforeUnloadEvent) {
      if (!dirty) return;
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => () => {
    generation.current += 1;
    loadGeneration.current += 1;
    controller.current?.abort();
  }, [applicationId]);

  function requestReload() {
    if (busy || reloading) return;
    if (!confirmDiscardUnsavedApplicationEdit(dirty, text => window.confirm(text))) return;
    explicitReload.current = true;
    setReload(value => value + 1);
  }

  function changeDraft(next: ApplicationEditDraft) {
    setDraft(next);
    saveAttempt.current = null;
    setFailed(false);
    setMessage("");
    setConflict(false);
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!view || busy || reloading) return;
    if (!signedIn) {
      setFailed(true);
      setMessage("로그인 상태를 확인한 뒤 저장해 주세요. 작성 중인 내용은 유지됩니다.");
      return;
    }
    const payload = applicationEditPayload(revision, draft);
    if (!payload) {
      setFailed(true);
      setMessage("회사명, 공고 제목, 주소, 마감 형식을 확인해 주세요. 작성 중인 내용은 유지됩니다.");
      return;
    }
    const body = retryApplicationEditBody(saveAttempt.current, revision, draft);
    if (!body) return;
    saveAttempt.current = body;
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("지원 내용을 저장하는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(`/api/applications/${applicationId}`, {
        method: "PUT",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: saveAttempt.current,
      });
      const data = await readJson(response);
      if (current !== generation.current) return;
      if (response.status === 409) {
        setConflict(true);
        throw new Error(mutationMessage(409, data, "지원 내용을 저장하지 못했습니다. 작성 중인 내용은 유지됩니다."));
      }
      if (!response.ok) throw new Error(mutationMessage(response.status, data, "지원 내용을 저장하지 못했습니다. 작성 중인 내용은 유지됩니다."));
      if (response.status !== 200 || !isApplication(data) || !editResponseMatches(payload, data, applicationId)) {
        throw new Error("저장 응답을 확인하지 못했습니다. 작성 중인 내용은 유지되며 같은 내용으로 다시 시도해 주세요.");
      }
      saveAttempt.current = null;
      setMessage("저장했습니다.");
      router.push(applicationHref(`/applications/${applicationId}`));
    } catch (error) {
      if (current !== generation.current || abort.signal.aborted) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 작성 중인 내용은 유지됩니다. 같은 내용으로 다시 시도해 주세요."));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  return <>
    <section aria-label="로그인 상태">
      <p id="login-status" role="status">{authFailed ? "로그인 상태를 확인하지 못했습니다. 다시 확인해 주세요."
        : !login ? "로그인 상태를 확인하는 중입니다."
        : login.kind === "signed-in" ? `${login.displayName ?? "로그인 사용자"}님으로 로그인했습니다.`
        : login.googleConfigured ? "저장하려면 먼저 로그인해 주세요."
        : "Google 로그인은 아직 준비 중입니다."}</p>
      {authFailed && <button type="button" onClick={() => setAuthReload(value => value + 1)}>로그인 상태 다시 확인</button>}
      {login?.kind === "signed-out" && login.googleConfigured && <a href={loginUrl}>Google 계정으로 로그인</a>}
    </section>
    <p role="status">{loadMessage}</p>
    {loadFailed && <p className="nav-links">
      <button type="button" disabled={busy || reloading} onClick={requestReload}>다시 시도</button>
      <Link href={`/applications/${applicationId}`}>지원 상세</Link>
    </p>}
    {notFound && <p>휴지통에 있는 지원은 수정할 수 없습니다.</p>}
    {view && <form onSubmit={save}>
      <p>준비 중과 지원 완료 모두 현재 공고와 메모를 수정할 수 있습니다. 제출 상태, 제출일, 제출 당시 공고는 이 화면에서 바꾸지 않습니다.</p>
      {view.submissionStatus === "SUBMITTED" && <p className="note">지원 완료된 현재 공고를 고쳐도 제출 당시 공고와 기존 자기소개서는 유지됩니다.</p>}
      <p>현재 상태: {view.submissionStatus === "PREPARING" ? "준비 중" : "지원 완료"}{view.submittedOn ? ` · 지원일 ${view.submittedOn}` : ""}</p>
      <p><label htmlFor="edit-companyName">회사명 (필수)</label>
        <textarea id="edit-companyName" value={draft.companyName} maxLength={MAX_COMPANY_NAME} disabled={busy}
          onChange={event => changeDraft({ ...draft, companyName: event.target.value })} style={{ display: "block", width: "100%" }} /></p>
      <p><label htmlFor="edit-postingTitle">공고 제목 (필수)</label>
        <textarea id="edit-postingTitle" value={draft.postingTitle} maxLength={MAX_POSTING_TITLE} disabled={busy}
          onChange={event => changeDraft({ ...draft, postingTitle: event.target.value })} style={{ display: "block", width: "100%" }} /></p>
      <p><label htmlFor="edit-sourceUrl">공고 주소</label>
        <input id="edit-sourceUrl" type="url" maxLength={MAX_SOURCE_URL} value={draft.sourceUrl} disabled={busy}
          onChange={event => changeDraft({ ...draft, sourceUrl: event.target.value })} style={{ width: "100%" }} /></p>
      <p><label htmlFor="edit-jobDescription">상세 업무</label>
        <textarea id="edit-jobDescription" value={draft.jobDescription} maxLength={MAX_LONG_TEXT} disabled={busy}
          onChange={event => changeDraft({ ...draft, jobDescription: event.target.value })} style={{ display: "block", width: "100%" }} /></p>
      <p><label htmlFor="edit-qualifications">자격 요건</label>
        <textarea id="edit-qualifications" value={draft.qualifications} maxLength={MAX_LONG_TEXT} disabled={busy}
          onChange={event => changeDraft({ ...draft, qualifications: event.target.value })} style={{ display: "block", width: "100%" }} /></p>
      <p><label htmlFor="edit-memo">메모</label>
        <textarea id="edit-memo" value={draft.memo} maxLength={MAX_MEMO} disabled={busy}
          onChange={event => changeDraft({ ...draft, memo: event.target.value })} style={{ display: "block", width: "100%" }} /></p>
      <label htmlFor="edit-deadline-kind">마감 유형</label>
      <select id="edit-deadline-kind" value={draft.kind} disabled={busy} onChange={event => changeDraft({
        ...draft, kind: event.target.value, date: event.target.value === "DATE" ? draft.date : "",
        closesAt: event.target.value === "DATE_TIME" ? draft.closesAt : "",
      })}>
        <option value="UNKNOWN">미확인</option>
        <option value="OPEN">상시 채용</option>
        <option value="DATE">날짜</option>
        <option value="DATE_TIME">정확한 시각</option>
      </select>
      {draft.kind === "DATE" && <p><label htmlFor="edit-deadline-date">마감일</label>
        <input id="edit-deadline-date" type="date" value={draft.date} disabled={busy}
          onChange={event => changeDraft({ ...draft, date: event.target.value })} /></p>}
      {draft.kind === "DATE_TIME" && <p><label htmlFor="edit-deadline-closesAt">마감 시각 (시간대·초·소수 초 포함, 예: 2027-01-15T18:00:00.123456+09:00)</label>
        <input id="edit-deadline-closesAt" type="text" value={draft.closesAt} disabled={busy}
          onChange={event => changeDraft({ ...draft, closesAt: event.target.value })} style={{ width: "100%" }} /></p>}
      <p className="note">마감 시각은 ISO 문자열로 읽고 저장합니다. 화면을 열기만 해서는 기존 시간대와 초 이하 정밀도를 바꾸지 않습니다.</p>
      <button type="submit" disabled={busy || reloading || !signedIn}>{busy ? "저장 중" : "지원 내용 저장"}</button>
      <p role={failed ? "alert" : "status"} aria-live="polite">{message}</p>
      {conflict && <p className="nav-links">
        <button type="button" disabled={busy || reloading} onClick={requestReload}>최신 내용 다시 확인</button>
        <button type="button" disabled={busy} onClick={() => { setConflict(false); setMessage("작성 중인 내용과 기준 버전을 유지합니다."); }}>취소</button>
      </p>}
    </form>}
  </>;
}
