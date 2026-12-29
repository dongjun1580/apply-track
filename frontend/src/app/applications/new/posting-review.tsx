"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { isExtractionResponse } from "@/lib/extraction-response";
import { saveAttempt } from "@/lib/save-attempt";
import { loginReadiness } from "@/lib/login-readiness";
import { validDeadline } from "@/lib/application-response";
import { hasUnappliedPastedPostingRaw, type PastedPostingCurrent } from "@/lib/pasted-posting-draft";
import PastedPostingPanel from "./pasted-posting-panel";

type Fields = { companyName: string; postingTitle: string; jobDescription: string; qualifications: string };
const empty: Fields = { companyName: "", postingTitle: "", jobDescription: "", qualifications: "" };
const labels: Record<keyof Fields, string> = { companyName: "회사명", postingTitle: "공고 제목", jobDescription: "상세 업무", qualifications: "자격 요건" };

export default function PostingReview({ loginUrl }: { loginUrl: string }) {
  const [sourceUrl, setSourceUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [memo, setMemo] = useState("");
  const [pastedRaw, setPastedRaw] = useState("");
  const retry = useRef<{body:string;id:string}|null>(null);
  const allowNavigation = useRef(false);
  const [fields, setFields] = useState(empty);
  const [kind, setKind] = useState("UNKNOWN");
  const [date, setDate] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [google, setGoogle] = useState(false);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [authState, setAuthState] = useState<"loading" | "signed-in" | "signed-out" | "error">("loading");
  const [authAttempt, setAuthAttempt] = useState(0);
  const [loggingOut, setLoggingOut] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [resultSource, setResultSource] = useState("");
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const hasUnsavedInput = Boolean(sourceUrl || memo || date || kind !== "UNKNOWN" || Object.values(fields).some(Boolean) || hasUnappliedPastedPostingRaw(pastedRaw));
  useEffect(() => {
    const abort = new AbortController();
    setAuthState("loading");
    async function checkLogin() {
      try {
        const [config, session] = await Promise.all([
          fetch("/api/auth/status", { signal: abort.signal, cache: "no-store" }),
          fetch("/api/auth/session", { signal: abort.signal, cache: "no-store" }),
        ]);
        if (!config.ok) throw new Error();
        const state = loginReadiness(await config.json(), session.status, session.status === 200 ? await session.json() : null);
        if (abort.signal.aborted) return;
        setGoogle(state.googleConfigured); setDisplayName(state.displayName); setAuthState(state.kind);
      } catch {
        if (!abort.signal.aborted) { setAuthState("error"); setDisplayName(null); }
      }
    }
    void checkLogin();
    return () => abort.abort();
  }, [authAttempt]);
  useEffect(() => () => controller.current?.abort(), []);
  useEffect(() => {
    if (!hasUnsavedInput) return;
    function warnOnLeave(event: BeforeUnloadEvent) {
      if (!allowNavigation.current) { event.preventDefault(); event.returnValue = ""; }
    }
    function restoreGuard() { allowNavigation.current = false; }
    window.addEventListener("beforeunload", warnOnLeave);
    window.addEventListener("pageshow", restoreGuard);
    return () => {
      window.removeEventListener("beforeunload", warnOnLeave);
      window.removeEventListener("pageshow", restoreGuard);
    };
  }, [hasUnsavedInput]);
  function invalidate() { generation.current++; controller.current?.abort(); setBusy(false); }
  function applyPastedCandidate(next: PastedPostingCurrent) {
    invalidate();
    setResultSource("");
    setWarnings([]);
    setFields({
      companyName: next.companyName,
      postingTitle: next.postingTitle,
      jobDescription: next.jobDescription,
      qualifications: next.qualifications,
    });
    setKind(next.deadlineKind);
    setDate(next.deadlineDate);
    setMessage("선택한 붙여넣기 후보를 반영했습니다. 저장 전에 내용을 확인해 주세요.");
  }
  async function logout() {
    setLoggingOut(true);
    try {
      const response = await fetch("/api/auth/csrf", { cache: "no-store" });
      if (!response.ok) throw new Error();
      const csrf = await response.json();
      if (typeof csrf.token !== "string" || !["X-CSRF-TOKEN", "X-XSRF-TOKEN"].includes(csrf.headerName)) throw new Error();
      const result = await fetch("/api/auth/logout", { method: "POST", headers: { [csrf.headerName]: csrf.token } });
      if (result.status !== 204) throw new Error();
      setDisplayName(null);
      setAuthState("signed-out");
      setMessage("로그아웃했습니다. 작성 중인 공고 정보는 이 화면에 유지됩니다.");
    } catch { setMessage("로그아웃하지 못했습니다. 작성 내용은 유지됩니다. 다시 시도해 주세요."); }
    finally { setLoggingOut(false); }
  }
  async function extract(event: FormEvent) {
    event.preventDefault();
    if (!sourceUrl.trim()) {
      setMessage("공고 주소를 입력한 뒤 가져오기를 눌러 주세요. 본문 붙여넣기나 직접 입력으로 계속할 수 있습니다.");
      return;
    }
    if ((Object.values(fields).some(Boolean) || kind !== "UNKNOWN" || date) && !window.confirm("가져온 정보로 현재 작성 내용을 바꿀까요?")) return;
    invalidate();
    const current = generation.current;
    const abort = new AbortController(); controller.current = abort;
    setBusy(true); setMessage("공고 정보를 가져오는 중입니다.");
    try {
      const csrfResponse = await fetch("/api/auth/csrf", { signal: abort.signal, cache: "no-store" });
      if (!csrfResponse.ok) throw new Error("연결하지 못했습니다. 직접 입력하거나 잠시 후 다시 시도해 주세요.");
      const csrf = await csrfResponse.json();
      if (typeof csrf.token !== "string" || !["X-CSRF-TOKEN", "X-XSRF-TOKEN"].includes(csrf.headerName)) throw new Error("요청을 준비하지 못했습니다.");
      const response = await fetch("/api/job-extractions", { method: "POST", signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token }, body: JSON.stringify({ sourceUrl }) });
      const data = await response.json();
      if (current !== generation.current) return;
      if (!response.ok) throw new Error(typeof data.detail === "string" ? data.detail : "가져오지 못했습니다. 직접 입력해 주세요.");
      if (!isExtractionResponse(data)) throw new Error("공고 응답을 확인하지 못했습니다.");
      setFields({ companyName: data.companyName ?? "", postingTitle: data.postingTitle ?? "", jobDescription: data.jobDescription ?? "", qualifications: data.qualifications ?? "" });
      setKind(data.deadline.kind); setDate(data.deadline.date ?? data.deadline.closesAt ?? "");
      setResultSource(data.sourceUrl);
      setWarnings([...(data.active === false ? ["종료된 공고입니다. 원문에서 지원 가능 여부를 확인해 주세요."] : []),
        ...(typeof data.deadlineLabel === "string" ? [`마감 안내: ${data.deadlineLabel}`] : []),
        ...data.missingFields.map((key: string) => `보완 필요: ${labels[key as keyof Fields] ?? (key === "deadline" ? "마감 정보" : key)}`), ...data.warnings]);
      setMessage("가져온 내용을 확인하고 빈 항목을 보완해 주세요.");
    } catch (error) {
      if (current === generation.current) setMessage(error instanceof Error ? error.message : "가져오지 못했습니다.");
    } finally { if (current === generation.current) setBusy(false); }
  }
  async function save() {
    if (authState !== "signed-in") {
      setMessage("로그인 상태를 확인한 뒤 로그인해 주세요. 작성 내용은 이 화면에 유지됩니다.");
      return;
    }
    setSaving(true);
    setMessage("지원 정보를 저장하는 중입니다.");
    try {
      if (!fields.companyName.trim() || !fields.postingTitle.trim()) throw new Error("회사명과 공고 제목을 입력해 주세요.");
      const deadline = kind === "DATE" ? {kind,date} : kind === "DATE_TIME" ? {kind,closesAt:date} : {kind};
      if (!validDeadline(deadline)) throw new Error("마감 날짜와 시간대가 포함된 시각 형식을 확인해 주세요.");
      const input = {...fields, sourceUrl:sourceUrl.trim() || null, memo:memo.trim() || null, deadline};
      const body = JSON.stringify(input);
      retry.current = saveAttempt(retry.current, body, () => crypto.randomUUID());
      const csrfResponse = await fetch("/api/auth/csrf",{cache:"no-store"});
      if (!csrfResponse.ok) throw new Error("저장 요청을 준비하지 못했습니다.");
      const csrf = await csrfResponse.json();
      if (typeof csrf.token !== "string" || !["X-CSRF-TOKEN","X-XSRF-TOKEN"].includes(csrf.headerName)) throw new Error("저장 요청을 준비하지 못했습니다.");
      const response = await fetch("/api/applications",{method:"POST",headers:{"Content-Type":"application/json",[csrf.headerName]:csrf.token},body:JSON.stringify({...input,requestId:retry.current.id})});
      const data = await response.json();
      if (response.status === 401) { setAuthState("signed-out"); setDisplayName(null); }
      if (!response.ok) throw new Error(response.status === 401 ? "로그인이 필요합니다. 입력 내용은 유지됩니다." : data.detail || "저장하지 못했습니다.");
      if (typeof data.id !== "string" || !/^[0-9a-f-]{36}$/i.test(data.id)) throw new Error("저장 응답을 확인하지 못했습니다. 같은 내용으로 다시 시도해 주세요.");
      allowNavigation.current = true;
      window.location.assign(`/applications/${data.id}`);
    } catch(error) {setMessage(error instanceof Error ? error.message : "저장하지 못했습니다. 입력은 유지됩니다.");}
    finally {setSaving(false);}
  }
  return <>
    <section aria-label="로그인 상태">
      <p id="login-status" role="status">{authState === "loading" ? "로그인 상태를 확인하는 중입니다."
        : authState === "error" ? "로그인 상태를 확인하지 못했습니다. 다시 확인해 주세요."
        : displayName ? `${displayName}님으로 로그인했습니다.`
        : google ? "저장하려면 먼저 로그인해 주세요. 로그인 이동 시 작성 내용이 사라집니다."
        : "Google 로그인은 아직 준비 중입니다. 정보를 작성할 수 있지만 저장은 로그인 후 가능합니다."}</p>
      {authState === "error" && <button type="button" onClick={() => setAuthAttempt(value => value + 1)}>로그인 상태 다시 확인</button>}
      {authState === "signed-in" && <button type="button" disabled={saving || loggingOut || busy} onClick={logout}>{loggingOut ? "로그아웃 중" : "로그아웃"}</button>}
      {authState === "signed-out" && google && <a aria-disabled={saving} onClick={event => {
        if (saving || (hasUnsavedInput && !window.confirm("로그인 페이지로 이동하면 작성 내용이 사라집니다. 이동할까요?"))) event.preventDefault();
        else allowNavigation.current = true;
      }} href={loginUrl}>Google 계정으로 로그인</a>}
    </section>
    <fieldset disabled={saving}>
      <label htmlFor="sourceUrl">공고 주소 (선택)</label>
      <input id="sourceUrl" form="posting-url-extraction" type="url" maxLength={4096} value={sourceUrl} onChange={e => { invalidate(); setSourceUrl(e.target.value); setMessage(""); }} style={{ width: "100%" }} />
    </fieldset>
    <PastedPostingPanel
      disabled={saving}
      raw={pastedRaw}
      current={{ ...fields, deadlineKind: kind, deadlineDate: date }}
      onRawChange={setPastedRaw}
      onActivity={invalidate}
      onApply={applyPastedCandidate}
    />
    <fieldset disabled={saving}>
      <button type="button" onClick={() => { invalidate(); setMessage("아래에 공고 정보를 직접 입력해 주세요."); requestAnimationFrame(() => document.getElementById("companyName")?.focus()); }}>직접 입력하기</button>
      <details id="posting-url-options">
        <summary>사람인 주소로 자동 가져오기 (선택)</summary>
        <p>사람인 주소로 자동 가져오기는 동작하지 않을 수 있습니다. 본문 붙여넣기나 직접 입력으로 계속할 수 있습니다.</p>
        <form id="posting-url-extraction" onSubmit={extract}>
          <button type="submit" disabled={busy || !sourceUrl.trim()}>공고 정보 가져오기</button>
          <button id="continue-with-paste" type="button" onClick={() => { invalidate(); requestAnimationFrame(() => document.getElementById("pasted-posting-body")?.focus()); }}>본문 붙여넣기로 계속</button>
        </form>
      </details>
    </fieldset>
    <div role="status" aria-live="polite"><p>{message}</p>{warnings.length > 0 && <><p>마지막 추출 공고의 확인 사항</p><ul>{warnings.map((warning, i) => <li key={i}>{warning}</li>)}</ul></>}</div>
    {resultSource && <p>현재 입력란 주소와 별개로, 아래 내용은 마지막으로 가져온 공고 정보입니다: {resultSource}</p>}
    <fieldset disabled={busy || saving}><legend>공고 정보 확인·수정</legend>
      <p>자동으로 채워지지 않은 항목은 원문을 확인해서 입력해 주세요.</p>
      {(Object.keys(empty) as (keyof Fields)[]).map(key => <p key={key}><label htmlFor={key}>{labels[key]}{key === "companyName" || key === "postingTitle" ? " (필수)" : ""}</label><textarea id={key} value={fields[key]} maxLength={key === "companyName" ? 200 : key === "postingTitle" ? 300 : 20000} onChange={e => setFields(previous => ({ ...previous, [key]: e.target.value }))} style={{ display: "block", width: "100%" }} /></p>)}
      <label htmlFor="deadline-kind">마감 유형</label><select id="deadline-kind" value={kind} onChange={e => { setKind(e.target.value); setDate(""); }}><option value="UNKNOWN">미확인</option><option value="OPEN">상시 채용</option><option value="DATE">날짜</option><option value="DATE_TIME">정확한 시각</option></select>
      <p><label htmlFor="application-memo">메모</label><textarea id="application-memo" maxLength={10000} value={memo} onChange={event => setMemo(event.target.value)} style={{display:"block",width:"100%"}} /></p>
      {(kind === "DATE" || kind === "DATE_TIME") && <p><label htmlFor="deadline-value">{kind === "DATE" ? "마감일" : "마감 시각 (시간대 포함, 예: 2027-01-15T18:00:00+09:00)"}</label><input id="deadline-value" type={kind === "DATE" ? "date" : "text"} value={date} onChange={e => setDate(e.target.value)} /></p>}
    </fieldset>
    <button type="button" disabled={busy || saving || loggingOut || authState !== "signed-in"} aria-describedby="login-status" onClick={save}>{saving ? "저장 중" : "준비 중으로 저장"}</button>
    <p>로그인 후 저장할 수 있습니다. 저장 전 페이지를 벗어나면 입력 내용이 사라집니다.</p>
  </>;
}
