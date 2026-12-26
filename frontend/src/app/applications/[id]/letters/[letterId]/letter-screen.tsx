"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { isApplication } from "@/lib/application-response";
import { koreanError, problemOf, readCsrf, readJson } from "@/lib/browser-api";
import { formatFileSize, kindLabel } from "@/lib/document-response";
import { loginReadiness, type LoginReadiness } from "@/lib/login-readiness";
import { answerCountView, countBasisNote } from "@/lib/letter-count";
import {
  applySavedLetter, canConfirmLetter, canStartOrRetryLetterFork, confirmDiscardUnsavedLetterDraft,
  confirmedAllCopyText, confirmedAnswerCopyText, isLetterDraftDirty, letterEditorReadonly, letterStatusLabel,
  nextAnswersSaveBody, nextLetterForkAttempt, shouldApplyLetterFetch, shouldClearLetterEditorOnLoad,
  updateLetterDraft, type LetterForkAttempt,
} from "@/lib/letter-draft";
import {
  confirmationAnswersIssue, draftsFromLetter, letterAnswersSavePayload, letterConfirmationPayload,
  letterForkPayload, normalizeAnswerText, type LetterAnswerDraft,
} from "@/lib/letter-request";
import {
  answersMatchNormalized, isForkedLetterView, isLetterView, letterDownloadPath, MAX_ANSWER_LENGTH,
  type LetterAnswerView, type LetterView,
} from "@/lib/letter-response";
import { limitUnitLabel, spacePolicyLabel } from "@/lib/preparation-response";
import ExtractionEntryLink from "@/app/extraction-entry-link";

function mutationMessage(status: number, data: unknown, fallback: string): string {
  const problem = problemOf(data);
  if (status === 401) return "로그인이 필요합니다. 작성 중인 답변은 유지됩니다.";
  if (status === 404) return "초안을 찾지 못했습니다. 작성 중인 답변은 유지됩니다.";
  if (status === 409 && problem?.code === "REVISION_CONFLICT") {
    return "다른 변경이 있어 저장하지 못했습니다. 작성 중인 답변은 유지됩니다. 최신 내용을 다시 확인해 주세요.";
  }
  if (status === 409 && problem?.code === "PREPARATION_CLOSED") {
    return "지원 완료된 지원의 초안은 바꿀 수 없습니다. 화면을 읽기 전용으로 다시 확인해 주세요.";
  }
  if (status === 409 && problem?.code === "LETTER_CONFIRMED") {
    return "이미 확정된 자기소개서는 바꿀 수 없습니다. 작성 중인 답변은 유지됩니다. 수정하려면 새 초안을 만들어 주세요.";
  }
  if (status === 409 && problem?.code === "LETTER_NOT_CONFIRMED") {
    return "확정본에서만 새 초안을 만들 수 있습니다.";
  }
  if (status === 409 && problem?.code === "ANSWER_LIMIT_EXCEEDED") {
    return "글자 수 제한을 초과해 확정하지 못했습니다. 작성 중인 답변은 유지됩니다.";
  }
  if (status === 409 && problem?.code === "REQUEST_CONFLICT") {
    return "같은 요청으로 다른 내용이 이미 처리되었습니다. 목록을 다시 확인해 주세요.";
  }
  if (status === 400 && problem?.code === "INVALID_LETTER") {
    return "답변과 확인 항목을 확인해 주세요. 작성 중인 답변은 유지됩니다.";
  }
  return typeof problem?.detail === "string" ? problem.detail : fallback;
}

function snapshotText(value: string | null): string {
  return value && value.trim() ? value : "확인할 수 없습니다.";
}

function AnswerCounts({ text, answer }: { text: string; answer: LetterAnswerView }) {
  const normalized = normalizeAnswerText(text);
  if (normalized === null) {
    return <p className="note">제어 문자가 있거나 20000자를 넘어 글자 수를 계산하지 않습니다.</p>;
  }
  const counts = answerCountView(normalized, answer.limitValue, answer.limitUnit, answer.spacePolicy);
  return <>
    <p>코드 포인트: 공백 포함 {counts.includedCodePoints} · 공백 제외 {counts.excludedCodePoints}</p>
    <p>UTF-8 참고 바이트: {counts.utf8Bytes}</p>
    {counts.characterLimit !== null && counts.appliedCodePoints !== null && <p>
      적용 글자 수: {counts.appliedCodePoints} / {counts.characterLimit}
      {counts.characterLimitExceeded ? " · 제한 초과" : ""}
    </p>}
    {answer.limitUnit === "BYTES" && <p>
      사이트 바이트 제한: {answer.limitValue ?? "없음"} · UTF-8 참고 값이며 사이트 통과 여부는 판정하지 않습니다.
    </p>}
    {counts.warnings.map(warning => <p key={warning} className="note">{warning}</p>)}
  </>;
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (!navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export default function LetterScreen({
  applicationId,
  letterId,
  loginUrl,
}: {
  applicationId: string;
  letterId: string;
  loginUrl: string;
}) {
  const router = useRouter();
  const [login, setLogin] = useState<LoginReadiness | null>(null);
  const [authFailed, setAuthFailed] = useState(false);
  const [authReload, setAuthReload] = useState(0);
  const [view, setView] = useState<LetterView | null>(null);
  const [drafts, setDrafts] = useState<LetterAnswerDraft[]>([]);
  const [parentStatus, setParentStatus] = useState<"PREPARING" | "SUBMITTED" | null>(null);
  const [loadMessage, setLoadMessage] = useState("불러오는 중입니다.");
  const [loadFailed, setLoadFailed] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [reload, setReload] = useState(0);
  const [conflict, setConflict] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [reviewed, setReviewed] = useState(false);
  const [siteLimitsReviewed, setSiteLimitsReviewed] = useState(false);
  const [confirmRetry, setConfirmRetry] = useState(false);
  const [forkRetry, setForkRetry] = useState(false);
  const [copyMessage, setCopyMessage] = useState("");
  const [copyFailed, setCopyFailed] = useState(false);
  const [copyFallback, setCopyFallback] = useState("");
  const saveAttempt = useRef<string | null>(null);
  const confirmAttempt = useRef<string | null>(null);
  const forkAttempt = useRef<LetterForkAttempt | null>(null);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const loadGeneration = useRef(0);
  const dirtyRef = useRef(false);
  const viewRef = useRef<LetterView | null>(null);
  const loadedKey = useRef<string | null>(null);
  const explicitReload = useRef(false);
  const [reloading, setReloading] = useState(false);

  const readonly = view ? letterEditorReadonly(parentStatus, view.status) : letterEditorReadonly(parentStatus, "DRAFT");
  const dirty = view && view.status === "DRAFT" ? isLetterDraftDirty(drafts, view) : false;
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
    const key = `${applicationId}:${letterId}`;
    const identityChanged = loadedKey.current !== null && loadedKey.current !== key;
    const firstLoad = loadedKey.current === null;
    loadedKey.current = key;
    if (identityChanged) {
      dirtyRef.current = false;
      saveAttempt.current = null;
      confirmAttempt.current = null;
      forkAttempt.current = null;
      explicitReload.current = false;
      setConfirmRetry(false);
      setForkRetry(false);
      setReviewed(false);
      setSiteLimitsReviewed(false);
      setCopyMessage("");
      setCopyFailed(false);
      setCopyFallback("");
    }
    const clearEditor = shouldClearLetterEditorOnLoad(viewRef.current !== null, identityChanged || firstLoad);
    if (clearEditor) {
      setView(null); setDrafts([]); setParentStatus(null); setLoadFailed(false); setNotFound(false);
      setLoadMessage("불러오는 중입니다."); setConflict(false);
    } else {
      setLoadFailed(false); setNotFound(false);
      setLoadMessage("최신 초안을 불러오는 중입니다. 작성 중인 답변은 유지됩니다.");
    }
    setReloading(true);
    async function load() {
      try {
        const [letterResponse, applicationResponse] = await Promise.all([
          fetch(`/api/applications/${applicationId}/letters/${letterId}`, { signal: abort.signal, cache: "no-store" }),
          fetch(`/api/applications/${applicationId}`, { signal: abort.signal, cache: "no-store" }),
        ]);
        if (!letterResponse.ok) {
          if (letterResponse.status === 404) {
            if (!abort.signal.aborted && current === loadGeneration.current) {
              explicitReload.current = false;
              setNotFound(true);
              setLoadFailed(true);
              setLoadMessage(clearEditor
                ? "초안을 찾지 못했습니다."
                : "초안을 찾지 못했습니다. 작성 중인 답변은 유지됩니다.");
            }
            return;
          }
          throw new Error(letterResponse.status === 401 ? "로그인 후 초안을 확인할 수 있습니다." : "초안을 불러오지 못했습니다.");
        }
        if (!applicationResponse.ok) {
          throw new Error(applicationResponse.status === 401 ? "로그인 후 지원 상태를 확인할 수 있습니다."
            : applicationResponse.status === 404 ? "지원 정보를 찾지 못했습니다."
            : "지원 상태를 불러오지 못했습니다.");
        }
        const letterData: unknown = await letterResponse.json();
        const applicationData: unknown = await applicationResponse.json();
        if (!shouldApplyLetterFetch({
          dirty: dirtyRef.current,
          explicitReload: explicitReload.current || clearEditor,
          generation: current,
          currentGeneration: loadGeneration.current,
          aborted: abort.signal.aborted,
        })) return;
        if (!isLetterView(letterData, applicationId, letterId)) throw new Error("초안 응답을 확인하지 못했습니다.");
        if (!isApplication(applicationData) || applicationData.id !== applicationId) {
          throw new Error("지원 상태 응답을 확인하지 못했습니다.");
        }
        dirtyRef.current = false;
        explicitReload.current = false;
        setView(letterData);
        setDrafts(draftsFromLetter(letterData));
        setParentStatus(applicationData.submissionStatus);
        setLoadMessage("");
        setLoadFailed(false);
        setConflict(false);
        setReviewed(false);
        setSiteLimitsReviewed(false);
      } catch (error) {
        if (!abort.signal.aborted && current === loadGeneration.current) {
          explicitReload.current = false;
          setLoadFailed(true);
          const text = koreanError(error, "초안을 불러오지 못했습니다.");
          setLoadMessage(!clearEditor && !text.includes("유지")
            ? `${text} 작성 중인 답변은 유지됩니다.`
            : text);
        }
      } finally {
        if (current === loadGeneration.current) setReloading(false);
      }
    }
    void load();
    return () => abort.abort();
  }, [applicationId, letterId, reload]);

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
  }, [applicationId, letterId]);

  function requestReload() {
    if (!confirmDiscardUnsavedLetterDraft(dirty, message => window.confirm(message))) return;
    explicitReload.current = true;
    setReload(value => value + 1);
  }

  function changeAnswer(questionId: string, text: string) {
    setDrafts(current => updateLetterDraft(current, questionId, text));
    saveAttempt.current = null;
    confirmAttempt.current = null;
    setConfirmRetry(false);
    setReviewed(false);
    setSiteLimitsReviewed(false);
    setFailed(false);
    setMessage("");
    setConflict(false);
  }

  async function saveAnswers(event: FormEvent) {
    event.preventDefault();
    if (!view || busy || reloading) return;
    if (parentStatus === null) {
      setFailed(true); setMessage("지원 상태를 확인한 뒤 답변을 저장해 주세요. 작성 중인 답변은 유지됩니다.");
      return;
    }
    if (readonly) {
      setFailed(true); setMessage("확정본이거나 지원 완료된 지원의 답변은 읽기만 할 수 있습니다.");
      return;
    }
    if (!signedIn) {
      setFailed(true); setMessage("로그인 상태를 확인한 뒤 답변을 저장해 주세요. 작성 중인 답변은 유지됩니다.");
      return;
    }
    const payload = letterAnswersSavePayload(
      view.revision, drafts, view.answers.map(answer => answer.questionId),
    );
    if (!payload) {
      setFailed(true); setMessage("답변은 문항마다 있어야 하며, 제어 문자 없이 20000자까지 입력할 수 있습니다. 작성 중인 답변은 유지됩니다.");
      return;
    }
    const body = JSON.stringify(payload);
    saveAttempt.current = nextAnswersSaveBody(saveAttempt.current, body);
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("답변을 중간 저장하는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(`/api/applications/${applicationId}/letters/${letterId}/answers`, {
        method: "PUT",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: saveAttempt.current,
      });
      const data = await readJson(response);
      if (current !== generation.current) return;
      if (response.status === 409 && ["REVISION_CONFLICT", "PREPARATION_CLOSED", "LETTER_CONFIRMED"]
        .includes(String(problemOf(data)?.code))) {
        setConflict(true);
        throw new Error(mutationMessage(409, data, "답변을 저장하지 못했습니다. 작성 중인 답변은 유지됩니다."));
      }
      if (!response.ok) throw new Error(mutationMessage(response.status, data, "답변을 저장하지 못했습니다. 작성 중인 답변은 유지됩니다."));
      if (response.status !== 200 || !isLetterView(data, applicationId, letterId)) {
        throw new Error("답변 저장 응답을 확인하지 못했습니다. 작성 중인 답변은 유지되며 같은 내용으로 다시 시도해 주세요.");
      }
      if (!answersMatchNormalized(data, payload.answers)) {
        throw new Error("저장된 답변이 요청과 다릅니다. 작성 중인 답변은 유지됩니다. 최신 내용을 다시 확인해 주세요.");
      }
      saveAttempt.current = null;
      const applied = applySavedLetter(data);
      setView(applied.view);
      setDrafts(applied.drafts);
      setConflict(false);
      setMessage("답변을 중간 저장했습니다. 확정이나 지원 상태 변경은 하지 않았습니다.");
    } catch (error) {
      if (current !== generation.current || abort.signal.aborted) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 작성 중인 답변은 유지됩니다. 같은 내용으로 다시 시도해 주세요."));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  async function confirmLetter(event: FormEvent) {
    event.preventDefault();
    if (!view || busy || reloading) return;
    if (parentStatus === null) {
      setFailed(true); setMessage("지원 상태를 확인한 뒤 확정해 주세요. 작성 중인 답변은 유지됩니다.");
      return;
    }
    if (!canConfirmLetter(parentStatus, view.status, confirmAttempt.current !== null)) {
      setFailed(true); setMessage("준비 중인 초안만 확정할 수 있습니다. 작성 중인 답변은 유지됩니다.");
      return;
    }
    if (!signedIn) {
      setFailed(true); setMessage("로그인 상태를 확인한 뒤 확정해 주세요. 작성 중인 답변은 유지됩니다.");
      return;
    }
    const saved = letterAnswersSavePayload(view.revision, drafts, view.answers.map(answer => answer.questionId));
    if (!saved) {
      setFailed(true); setMessage("답변은 문항마다 있어야 하며, 제어 문자 없이 20000자까지 입력할 수 있습니다. 작성 중인 답변은 유지됩니다.");
      return;
    }
    const issue = confirmationAnswersIssue(saved.answers, view.answers);
    if (issue) {
      setFailed(true); setMessage(issue);
      return;
    }
    const payload = letterConfirmationPayload(view.revision, drafts, view.answers, reviewed, siteLimitsReviewed);
    if (!payload) {
      setFailed(true); setMessage("답변 검토와 실제 사이트 제한 확인을 모두 체크해 주세요. 작성 중인 답변은 유지됩니다.");
      return;
    }
    const body = JSON.stringify(payload);
    confirmAttempt.current = nextAnswersSaveBody(confirmAttempt.current, body);
    setConfirmRetry(true);
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("현재 답변을 저장하고 확정하는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(`/api/applications/${applicationId}/letters/${letterId}/confirmation`, {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: confirmAttempt.current,
      });
      const data = await readJson(response);
      if (current !== generation.current) return;
      if (response.status === 409 && ["REVISION_CONFLICT", "PREPARATION_CLOSED", "LETTER_CONFIRMED", "ANSWER_LIMIT_EXCEEDED"]
        .includes(String(problemOf(data)?.code))) {
        confirmAttempt.current = null;
        setConfirmRetry(false);
        if (problemOf(data)?.code === "REVISION_CONFLICT" || problemOf(data)?.code === "PREPARATION_CLOSED"
          || problemOf(data)?.code === "LETTER_CONFIRMED") {
          setConflict(true);
        }
      }
      if (!response.ok) throw new Error(mutationMessage(response.status, data, "확정하지 못했습니다. 작성 중인 답변은 유지됩니다."));
      if (response.status !== 200 || !isLetterView(data, applicationId, letterId) || data.status !== "CONFIRMED") {
        throw new Error("확정 응답을 확인하지 못했습니다. 작성 중인 답변은 유지되며 같은 내용으로 다시 시도해 주세요.");
      }
      if (!answersMatchNormalized(data, payload.answers)) {
        throw new Error("확정된 답변이 요청과 다릅니다. 작성 중인 답변은 유지됩니다. 최신 내용을 다시 확인해 주세요.");
      }
      confirmAttempt.current = null;
      setConfirmRetry(false);
      const applied = applySavedLetter(data);
      setView(applied.view);
      setDrafts(applied.drafts);
      setReviewed(false);
      setSiteLimitsReviewed(false);
      setConflict(false);
      setMessage("자기소개서를 확정했습니다. 지원 상태는 바꾸지 않았습니다.");
    } catch (error) {
      if (current !== generation.current || abort.signal.aborted) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 작성 중인 답변은 유지됩니다. 같은 내용으로 다시 시도해 주세요."));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  async function forkLetter() {
    if (!view || busy || reloading) return;
    if (!canStartOrRetryLetterFork(parentStatus, view.status, forkAttempt.current !== null)) {
      setFailed(true); setMessage("준비 중인 지원의 확정본에서만 새 초안을 만들 수 있습니다.");
      return;
    }
    if (!signedIn) {
      setFailed(true); setMessage("로그인 상태를 확인한 뒤 새 초안을 만들어 주세요.");
      return;
    }
    forkAttempt.current = nextLetterForkAttempt(forkAttempt.current, () => crypto.randomUUID());
    setForkRetry(true);
    const payload = letterForkPayload(forkAttempt.current.requestId);
    if (!payload) {
      setFailed(true); setMessage("새 초안 요청을 준비하지 못했습니다.");
      return;
    }
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("확정본에서 새 초안을 만드는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(`/api/applications/${applicationId}/letters/${letterId}/fork`, {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: JSON.stringify(payload),
      });
      const data = await readJson(response);
      if (current !== generation.current) return;
      if (response.status === 409 && ["LETTER_NOT_CONFIRMED", "PREPARATION_CLOSED", "REQUEST_CONFLICT"]
        .includes(String(problemOf(data)?.code))) {
        forkAttempt.current = null;
        setForkRetry(false);
      }
      if (!response.ok) throw new Error(mutationMessage(response.status, data, "새 초안을 만들지 못했습니다."));
      if (response.status !== 201 || !isForkedLetterView(data, applicationId, letterId)) {
        throw new Error("새 초안 응답을 확인하지 못했습니다. 같은 요청으로 다시 시도해 주세요.");
      }
      forkAttempt.current = null;
      setForkRetry(false);
      router.push(`/applications/${applicationId}/letters/${data.id}`);
    } catch (error) {
      if (current !== generation.current || abort.signal.aborted) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 같은 요청으로 다시 시도해 주세요."));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  async function copyConfirmed(text: string | null) {
    if (!view || view.status !== "CONFIRMED" || text === null) {
      setCopyFailed(true);
      setCopyMessage("확정본의 저장된 답변만 복사할 수 있습니다.");
      setCopyFallback("");
      return;
    }
    const copied = await writeClipboard(text);
    if (copied) {
      setCopyFailed(false);
      setCopyFallback("");
      setCopyMessage("확정본을 복사했습니다.");
      return;
    }
    setCopyFailed(true);
    setCopyFallback(text);
    setCopyMessage("클립보드에 복사하지 못했습니다. 아래 읽기 전용 텍스트를 선택해 직접 복사해 주세요.");
  }

  const confirmIssue = view && view.status === "DRAFT"
    ? (() => {
      const saved = letterAnswersSavePayload(view.revision, drafts, view.answers.map(answer => answer.questionId));
      if (!saved) return "답변 형식을 확인한 뒤 확정할 수 있습니다.";
      return confirmationAnswersIssue(saved.answers, view.answers);
    })()
    : null;

  return <>
    <section aria-label="로그인 상태">
      <p role="status">{authFailed ? "로그인 상태를 확인하지 못했습니다. 다시 확인해 주세요."
        : !login ? "로그인 상태를 확인하는 중입니다."
        : login.kind === "signed-in" ? `${login.displayName}님으로 로그인했습니다.`
        : login.googleConfigured ? "답변을 저장하거나 확정하려면 먼저 로그인해 주세요."
        : "Google 로그인이 아직 준비 중입니다. 준비 후 답변을 저장할 수 있습니다."}</p>
      {authFailed && <button type="button" onClick={() => setAuthReload(value => value + 1)}>로그인 상태 다시 확인</button>}
      {login?.kind === "signed-out" && login.googleConfigured && <p><a href={loginUrl} onClick={event => {
        if (dirty && !window.confirm("로그인 페이지로 이동하면 작성 중인 답변이 사라집니다. 이동할까요?")) {
          event.preventDefault();
        }
      }}>Google 계정으로 로그인</a></p>}
    </section>

    <p role={loadFailed ? "alert" : "status"}>{loadMessage}</p>
    {loadFailed && !notFound && <button type="button" disabled={reloading} onClick={requestReload}>초안 다시 불러오기</button>}
    {conflict && <p>
      <button type="button" disabled={busy || reloading} onClick={requestReload}>최신 초안 다시 확인</button>
    </p>}

    {view && parentStatus && <>
      <p>{letterStatusLabel(view.status, view.origin)} · 저장 번호 {view.revision} · {parentStatus === "PREPARING" ? "준비 중" : "지원 완료"}</p>
      {view.parentLetterId && <p className="note">확정본에서 만든 초안입니다. 원본 확정본의 공고·문항·답변을 복사했습니다.</p>}
      {view.status === "CONFIRMED" && <p className="note">확정 시각 {view.confirmedAt}. 확정본은 수정할 수 없습니다. 고치려면 새 초안을 만드세요.</p>}
      {readonly && view.status === "DRAFT" && <p className="note">지원 완료된 지원의 초안은 읽기만 할 수 있습니다. 초안 상태가 작성 중이어도 지원 완료이면 수정하지 않습니다.</p>}
      {readonly && view.status === "CONFIRMED" && parentStatus === "SUBMITTED" && <p className="note">지원 완료된 지원의 확정본은 읽기와 복사만 할 수 있습니다.</p>}
      <p className="note">{view.origin === "AI" ? "생성 수정안을 가져와 만든 초안입니다." : "직접 작성 초안입니다."} 중간 저장은 공고별 글자 수·바이트 제한을 검사하지 않습니다. 확정 전에 이 앱의 글자 수 기준과 실제 사이트 제한을 확인합니다.</p>
      <p className="note">{countBasisNote()}</p>

      <section className="status-card" aria-labelledby="posting-heading">
        <h2 id="posting-heading">고정된 공고</h2>
        <p>{view.posting.companyName} · {view.posting.postingTitle}</p>
        <p>{snapshotText(view.posting.sourceUrl)}</p>
        <h3>상세 업무</h3>
        <p style={{ whiteSpace: "pre-wrap" }}>{snapshotText(view.posting.jobDescription)}</p>
        <h3>자격 요건</h3>
        <p style={{ whiteSpace: "pre-wrap" }}>{snapshotText(view.posting.qualifications)}</p>
      </section>

      <section className="status-card" aria-labelledby="input-heading">
        <h2 id="input-heading">고정된 선택 문서</h2>
        {view.inputs.length === 0 && <p>이 초안을 만들 때 선택한 기본 문서가 없습니다.</p>}
        {view.inputs.map(input => {
          const href = letterDownloadPath(input.file.id);
          return <article key={input.documentVersionId}>
            <h3>{kindLabel(input.kind)}</h3>
            <p>{input.documentTitle} · 버전 {input.versionNo}</p>
            <p>{input.file.originalName} · {formatFileSize(input.file.size)}</p>
            {href ? <p><a href={href}>다운로드</a></p> : <p>다운로드할 수 없습니다.</p>}
            <p><ExtractionEntryLink versionId={input.documentVersionId} /></p>
          </article>;
        })}
      </section>

      <section className="status-card" aria-labelledby="answer-heading">
        <h2 id="answer-heading">문항과 답변</h2>
        {readonly ? [...view.answers].sort((left, right) => left.position - right.position).map(answer => <article key={answer.questionId}>
          <h3>{answer.position}번 문항</h3>
          <p style={{ whiteSpace: "pre-wrap" }}>{answer.prompt}</p>
          <p>제한: {answer.limitValue === null ? "없음" : `${answer.limitValue} · ${limitUnitLabel(answer.limitUnit)}`}</p>
          <p>공백: {spacePolicyLabel(answer.spacePolicy)}</p>
          <p style={{ whiteSpace: "pre-wrap" }}>{answer.text || "아직 작성하지 않았습니다."}</p>
          <AnswerCounts text={answer.text} answer={answer} />
          {view.status === "CONFIRMED" && <p>
            <button type="button" disabled={busy} onClick={() => { void copyConfirmed(confirmedAnswerCopyText(view, answer.questionId)); }}>
              이 문항 답변 복사
            </button>
          </p>}
        </article>) : <form onSubmit={saveAnswers}>
          {[...view.answers].sort((left, right) => left.position - right.position).map(answer => {
            const draft = drafts.find(item => item.questionId === answer.questionId);
            return <fieldset key={answer.questionId} className="status-card">
              <legend>{answer.position}번 문항</legend>
              <p style={{ whiteSpace: "pre-wrap" }}>{answer.prompt}</p>
              <p>제한: {answer.limitValue === null ? "없음" : `${answer.limitValue} · ${limitUnitLabel(answer.limitUnit)}`}</p>
              <p>공백: {spacePolicyLabel(answer.spacePolicy)}</p>
              <p>
                <label htmlFor={`answer-${answer.questionId}`}>답변</label>
                <textarea id={`answer-${answer.questionId}`} value={draft?.text ?? ""} maxLength={MAX_ANSWER_LENGTH}
                  disabled={busy || reloading} rows={8} style={{ width: "100%" }}
                  onChange={event => changeAnswer(answer.questionId, event.target.value)} />
              </p>
              <AnswerCounts text={draft?.text ?? ""} answer={answer} />
            </fieldset>;
          })}
          <p>
            <button type="submit" disabled={busy || reloading || !signedIn}>{busy ? "저장 중" : "답변 중간 저장"}</button>
          </p>
          <p className="note">빈 답변도 중간 저장할 수 있습니다. 저장 실패 시 작성 내용은 유지됩니다.</p>
        </form>}
      </section>

      {view.status === "DRAFT" && canConfirmLetter(parentStatus, view.status, confirmRetry) && <form className="status-card" onSubmit={confirmLetter}>
        <h2>확정</h2>
        <p className="note">확정은 현재 작성 중인 답변을 함께 저장합니다. 실패하면 입력은 유지됩니다. 실제 채용 사이트로 전송하지 않습니다.</p>
        {confirmIssue && <p className="note">{confirmIssue}</p>}
        {confirmRetry && <p className="note">이전 확정 요청이 끝나지 않았습니다. 같은 내용으로 다시 시도해 주세요.</p>}
        <p>
          <label htmlFor="letter-reviewed">
            <input id="letter-reviewed" type="checkbox" checked={reviewed} disabled={busy || reloading}
              onChange={event => { setReviewed(event.target.checked); setFailed(false); setMessage(""); }} />
            {" "}모든 문항의 답변을 검토했습니다.
          </label>
        </p>
        <p>
          <label htmlFor="letter-site-limits">
            <input id="letter-site-limits" type="checkbox" checked={siteLimitsReviewed} disabled={busy || reloading}
              onChange={event => { setSiteLimitsReviewed(event.target.checked); setFailed(false); setMessage(""); }} />
            {" "}실제 채용 사이트의 제한·계산 기준과 답변을 확인했습니다.
          </label>
        </p>
        <p>
          <button type="submit" disabled={busy || reloading || !signedIn || Boolean(confirmIssue) || !reviewed || !siteLimitsReviewed}>
            {busy ? "확정 중" : confirmRetry ? "같은 내용으로 다시 확정" : "자기소개서 확정"}
          </button>
        </p>
      </form>}

      {view.status === "CONFIRMED" && <section className="status-card" aria-labelledby="copy-heading">
        <h2 id="copy-heading">확정본 복사</h2>
        <p className="note">저장된 확정본만 복사합니다. 작성 중이거나 저장하지 않은 값은 복사하지 않습니다.</p>
        <p>
          <button type="button" disabled={busy} onClick={() => { void copyConfirmed(confirmedAllCopyText(view)); }}>
            전체 복사
          </button>
        </p>
        <p role={copyFailed ? "alert" : "status"} aria-live="polite">{copyMessage}</p>
        {copyFallback && <p>
          <label htmlFor="copy-fallback">직접 복사할 확정본 텍스트</label>
          <textarea id="copy-fallback" readOnly value={copyFallback} rows={10} style={{ width: "100%" }} />
        </p>}
        {canStartOrRetryLetterFork(parentStatus, view.status, forkRetry) && <>
          {forkRetry && <p className="note">이전 새 초안 요청이 끝나지 않았습니다. 같은 요청으로 다시 시도해 주세요.</p>}
          <p>
            <button type="button" disabled={busy || reloading || !signedIn} onClick={() => { void forkLetter(); }}>
              {busy ? "만드는 중" : forkRetry ? "같은 요청으로 다시 만들기" : "이 확정본으로 새 초안 만들기"}
            </button>
          </p>
        </>}
      </section>}

      <p role={failed ? "alert" : "status"} aria-live="polite">{message}</p>
    </>}
  </>;
}
