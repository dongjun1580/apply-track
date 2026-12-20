"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { isApplication, type ApplicationDetail } from "@/lib/application-response";
import { canConfirmSubmission, seoulToday, submissionPayload, type SubmissionRequest } from "@/lib/submission-request";

type Problem = { code?: unknown; detail?: unknown };

function problemMessage(status: number, data: Problem | null): string {
  if (status === 401) return "로그인이 필요합니다. 선택한 지원일과 확인 내용은 유지됩니다.";
  if (status === 404) return "지원 정보를 찾지 못했습니다. 선택한 내용은 유지됩니다.";
  if (status === 400) return "지원일을 확인해 주세요. 오늘 또는 이전 날짜만 기록할 수 있습니다.";
  if (status === 409 && data?.code === "SUBMISSION_CONFLICT") {
    return "이미 지원 완료로 기록되었거나 현재 상태와 맞지 않습니다. 화면의 상태를 바꾸지 않았습니다. 최신 정보를 다시 확인해 주세요.";
  }
  if (status === 409) {
    return "다른 변경이 있어 기록하지 못했습니다. 화면의 상태를 바꾸지 않았습니다. 최신 정보를 다시 확인해 주세요.";
  }
  return typeof data?.detail === "string" ? data.detail : "지원 완료로 기록하지 못했습니다. 선택한 내용은 유지됩니다.";
}

export default function SubmissionForm({
  applicationId,
  revision,
  onSubmitted,
  onReload,
}: {
  applicationId: string;
  revision: number;
  onSubmitted: (detail: ApplicationDetail) => void;
  onReload: () => void;
}) {
  const today = seoulToday();
  const [submittedOn, setSubmittedOn] = useState(today);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const retry = useRef<SubmissionRequest | null>(null);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const ready = canConfirmSubmission(submittedOn, confirmed, today);

  useEffect(() => () => {
    generation.current += 1;
    controller.current?.abort();
  }, [applicationId, revision]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!ready || busy) return;
    const next = retry.current && retry.current.submittedOn === submittedOn && retry.current.revision === revision
      ? retry.current
      : submissionPayload(submittedOn, revision, today);
    if (!next) {
      setFailed(true);
      setMessage("지원일을 확인해 주세요. 오늘 또는 이전 날짜만 기록할 수 있습니다.");
      return;
    }
    retry.current = next;
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true);
    setConflict(false);
    setFailed(false);
    setMessage("지원 완료 기록을 저장하는 중입니다.");
    try {
      const csrfResponse = await fetch("/api/auth/csrf", { signal: abort.signal, cache: "no-store" });
      if (!csrfResponse.ok) throw new Error("요청을 준비하지 못했습니다. 선택한 내용은 유지됩니다.");
      const csrf = await csrfResponse.json();
      if (typeof csrf.token !== "string" || !["X-CSRF-TOKEN", "X-XSRF-TOKEN"].includes(csrf.headerName)) {
        throw new Error("요청을 준비하지 못했습니다. 선택한 내용은 유지됩니다.");
      }
      const response = await fetch(`/api/applications/${applicationId}/submission`, {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: JSON.stringify(next),
      });
      const data: unknown = await response.json().catch(() => null);
      if (current !== generation.current) return;
      const problem = data && typeof data === "object" ? data as Problem : null;
      if (response.status === 409) {
        setConflict(true);
        setFailed(true);
        setMessage(problemMessage(409, problem));
        return;
      }
      if (!response.ok) throw new Error(problemMessage(response.status, problem));
      if (response.status !== 200 || !isApplication(data) || data.id !== applicationId
        || data.submissionStatus !== "SUBMITTED" || data.submittedOn !== next.submittedOn) {
        throw new Error("저장 응답을 확인하지 못했습니다. 같은 내용으로 다시 시도해 주세요.");
      }
      retry.current = null;
      onSubmitted(data);
    } catch (error) {
      if (current !== generation.current || abort.signal.aborted) return;
      setFailed(true);
      const text = error instanceof Error ? error.message : "";
      setMessage(/[가-힣]/.test(text)
        ? text
        : "연결하지 못했습니다. 선택한 지원일과 확인 내용은 유지됩니다. 같은 내용으로 다시 시도해 주세요.");
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  return <form onSubmit={submit} aria-labelledby="submission-heading">
    <h3 id="submission-heading">지원 완료 기록</h3>
    <p>채용 사이트에서 실제로 지원을 마친 뒤에만 기록해 주세요. 이 작업은 지원 완료 사실을 남기며, 채용 사이트에 지원서를 보내거나 이력서·자기소개서를 제출하지 않습니다.</p>
    <p>
      <label htmlFor="submitted-on">지원일</label>
      <input id="submitted-on" type="date" required max={today} value={submittedOn} disabled={busy}
        onChange={event => { setSubmittedOn(event.target.value); setFailed(false); setMessage(""); setConflict(false); }} />
    </p>
    <p>
      <label htmlFor="submission-confirmed">
        <input id="submission-confirmed" type="checkbox" checked={confirmed} disabled={busy}
          onChange={event => { setConfirmed(event.target.checked); setFailed(false); setMessage(""); setConflict(false); }} />
        {" "}채용 사이트에서 실제로 지원을 완료했습니다.
      </label>
    </p>
    <button type="submit" disabled={!ready || busy}>{busy ? "기록 중" : "지원 완료로 표시"}</button>
    <p role={failed ? "alert" : "status"} aria-live="polite">{message}</p>
    {conflict && <button type="button" disabled={busy} onClick={onReload}>최신 정보 다시 확인</button>}
  </form>;
}
