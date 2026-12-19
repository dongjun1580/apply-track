"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { isExtractionResponse } from "@/lib/extraction-response";
import { saveAttempt } from "@/lib/save-attempt";

type Fields = { companyName: string; postingTitle: string; jobDescription: string; qualifications: string };
const empty: Fields = { companyName: "", postingTitle: "", jobDescription: "", qualifications: "" };
const labels: Record<keyof Fields, string> = { companyName: "회사명", postingTitle: "공고 제목", jobDescription: "상세 업무", qualifications: "자격 요건" };

export default function PostingReview({ loginUrl }: { loginUrl: string }) {
  const [sourceUrl, setSourceUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [memo, setMemo] = useState("");
  const retry = useRef<{body:string;id:string}|null>(null);
  const [fields, setFields] = useState(empty);
  const [kind, setKind] = useState("UNKNOWN");
  const [date, setDate] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [google, setGoogle] = useState(false);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [resultSource, setResultSource] = useState("");
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    const abort = new AbortController();
    fetch("/api/auth/status", { signal: abort.signal, cache: "no-store" }).then(r => r.ok ? r.json() : null)
      .then(data => setGoogle(data?.googleConfigured === true)).catch(() => {});
    fetch("/api/auth/session", { signal: abort.signal, cache: "no-store" }).then(r => r.ok ? r.json() : null)
      .then(data => { if (data?.authenticated === true) setDisplayName(typeof data.displayName === "string" ? data.displayName : "사용자"); }).catch(() => {});
    return () => { abort.abort(); controller.current?.abort(); };
  }, []);
  function invalidate() { generation.current++; controller.current?.abort(); setBusy(false); }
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
      setMessage("로그아웃했습니다. 작성 중인 공고 정보는 이 화면에 유지됩니다.");
    } catch { setMessage("로그아웃하지 못했습니다. 작성 내용은 유지됩니다. 다시 시도해 주세요."); }
    finally { setLoggingOut(false); }
  }
  async function extract(event: FormEvent) {
    event.preventDefault();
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
    setSaving(true);
    try {
      if (!fields.companyName.trim() || !fields.postingTitle.trim()) throw new Error("회사명과 공고 제목을 입력해 주세요.");
      const deadline = kind === "DATE" ? {kind,date} : kind === "DATE_TIME" ? {kind,closesAt:date} : {kind};
      const input = {...fields, sourceUrl:sourceUrl.trim() || null, memo:memo.trim() || null, deadline};
      const body = JSON.stringify(input);
      retry.current = saveAttempt(retry.current, body, () => crypto.randomUUID());
      const csrfResponse = await fetch("/api/auth/csrf",{cache:"no-store"});
      if (!csrfResponse.ok) throw new Error("저장 요청을 준비하지 못했습니다.");
      const csrf = await csrfResponse.json();
      if (typeof csrf.token !== "string" || !["X-CSRF-TOKEN","X-XSRF-TOKEN"].includes(csrf.headerName)) throw new Error("저장 요청을 준비하지 못했습니다.");
      const response = await fetch("/api/applications",{method:"POST",headers:{"Content-Type":"application/json",[csrf.headerName]:csrf.token},body:JSON.stringify({...input,requestId:retry.current.id})});
      const data = await response.json();
      if (!response.ok) throw new Error(response.status === 401 ? "로그인이 필요합니다. 입력 내용은 유지됩니다." : data.detail || "저장하지 못했습니다.");
      if (typeof data.id !== "string" || !/^[0-9a-f-]{36}$/i.test(data.id)) throw new Error("저장 응답을 확인하지 못했습니다. 같은 내용으로 다시 시도해 주세요.");
      window.location.assign(`/applications/${data.id}`);
    } catch(error) {setMessage(error instanceof Error ? error.message : "저장하지 못했습니다. 입력은 유지됩니다.");}
    finally {setSaving(false);}
  }
  return <>
    {displayName ? <p>{displayName}님으로 로그인했습니다. <button type="button" disabled={saving || loggingOut || busy} onClick={logout}>{loggingOut ? "로그아웃 중" : "로그아웃"}</button></p> : google ? <a aria-disabled={saving} onClick={event => {if(saving) event.preventDefault();}} href={loginUrl}>Google 계정으로 로그인</a> : <p>Google 로그인은 아직 준비 중입니다. 공고 정보는 아래에서 작성할 수 있습니다.</p>}
    <fieldset disabled={saving}><form onSubmit={extract}>
      <label htmlFor="sourceUrl">사람인 공고 주소</label><input id="sourceUrl" type="url" required maxLength={4096} value={sourceUrl} onChange={e => { invalidate(); setSourceUrl(e.target.value); setMessage(""); }} style={{ width: "100%" }} />
      <button type="submit" disabled={busy}>공고 정보 가져오기</button>
      <button type="button" onClick={() => { invalidate(); setMessage("아래에 공고 정보를 직접 입력해 주세요."); }}>직접 입력하기</button>
    </form></fieldset>
    <p role="status" aria-live="polite">{message}</p>
    {resultSource && <p>현재 입력란 주소와 별개로, 아래 내용은 마지막으로 가져온 공고 정보입니다: {resultSource}</p>}
    {warnings.map((warning, i) => <p key={i}>{warning}</p>)}
    <fieldset disabled={busy || saving}><legend>공고 정보 확인·수정</legend>
      <p>자동으로 채워지지 않은 항목은 원문을 확인해서 입력해 주세요.</p>
      {(Object.keys(empty) as (keyof Fields)[]).map(key => <p key={key}><label htmlFor={key}>{labels[key]}{key === "companyName" || key === "postingTitle" ? " (필수)" : ""}</label><textarea id={key} value={fields[key]} maxLength={key === "companyName" ? 200 : key === "postingTitle" ? 300 : 20000} onChange={e => setFields(previous => ({ ...previous, [key]: e.target.value }))} style={{ display: "block", width: "100%" }} /></p>)}
      <label htmlFor="deadline-kind">마감 유형</label><select id="deadline-kind" value={kind} onChange={e => { setKind(e.target.value); setDate(""); }}><option value="UNKNOWN">미확인</option><option value="OPEN">상시 채용</option><option value="DATE">날짜</option><option value="DATE_TIME">정확한 시각</option></select>
      <p><label htmlFor="application-memo">메모</label><textarea id="application-memo" maxLength={10000} value={memo} onChange={event => setMemo(event.target.value)} style={{display:"block",width:"100%"}} /></p>
      {(kind === "DATE" || kind === "DATE_TIME") && <p><label htmlFor="deadline-value">{kind === "DATE" ? "마감일" : "마감 시각 (시간대 포함, 예: 2027-01-15T18:00:00+09:00)"}</label><input id="deadline-value" type={kind === "DATE" ? "date" : "text"} value={date} onChange={e => setDate(e.target.value)} /></p>}
    </fieldset>
    <button type="button" disabled={busy || saving} onClick={save}>{saving ? "저장 중" : "준비 중으로 저장"}</button>
    <p>로그인 후 저장할 수 있습니다. 저장 전 페이지를 벗어나면 입력 내용이 사라집니다.</p>
  </>;
}
