"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { koreanError, problemOf, readCsrf, readJson } from "@/lib/browser-api";
import { loginReadiness, type LoginReadiness } from "@/lib/login-readiness";
import {
  applyCaptureViewKeepingDraft, canAddQuestion, confirmDiscardUnsavedDraft, isQuestionDraftDirty,
  moveQuestionDraft, resetConfirmedOnContentEdit, savedQuestionInputs,
} from "@/lib/preparation-draft";
import {
  captureAttachPayload, draftsFromView, emptyQuestionDraft, questionsSavePayload, sameQuestionInputs, type QuestionDraft,
} from "@/lib/preparation-request";
import {
  captureDownloadPath, formatCaptureSize, isCaptureCreated, isPreparationView, limitUnitLabel,
  MAX_CAPTURES, MAX_PROMPT_LENGTH, MAX_QUESTIONS, spacePolicyLabel, type CaptureView, type LimitUnit,
  type PreparationView, type SpacePolicy,
} from "@/lib/preparation-response";
import {
  CAPTURE_ACCEPT, nextCaptureUploadAttempt, uploadBrowserCapture, validateSelectedCapture,
  type PreparationUploadAttempt,
} from "@/lib/preparation-upload";
import { ocrPrompts } from "@/lib/question-split";
import { extractPromptLimit, separateLimit } from "@/lib/prompt-limit";
import QuestionSplit from "./question-split";
import { splitDrafts } from "@/lib/split-drafts";
import { addOcrPromptToDrafts } from "@/lib/capture-extraction-draft";
import CaptureOcrPanel from "./capture-ocr-panel";

function mutationMessage(status: number, data: unknown, fallback: string): string {
  const problem = problemOf(data);
  if (status === 401) return "로그인이 필요합니다. 작성 중인 내용은 유지됩니다.";
  if (status === 404) return "지원 정보 또는 캡처를 찾지 못했습니다. 작성 중인 내용은 유지됩니다.";
  if (status === 409 && problem?.code === "REVISION_CONFLICT") {
    return "다른 변경이 있어 저장하지 못했습니다. 작성 중인 내용은 유지됩니다. 최신 내용을 다시 확인해 주세요.";
  }
  if (status === 409 && problem?.code === "PREPARATION_CLOSED") {
    return "지원 완료된 지원의 준비 내용은 바꿀 수 없습니다. 화면을 읽기 전용으로 다시 확인해 주세요.";
  }
  if (status === 409 && problem?.code === "CAPTURE_LIMIT_REACHED") {
    return "캡처는 최대 20개까지 보관할 수 있습니다. 선택한 파일은 유지됩니다.";
  }
  if (status === 409 && problem?.code === "CAPTURE_EXISTS") {
    return "같은 캡처 파일이 이미 연결되어 있습니다. 올린 파일은 유지됩니다.";
  }
  if (status === 409 && problem?.code === "REQUEST_CONFLICT") {
    return "같은 요청으로 다른 내용이 이미 처리되었습니다. 작성 중인 내용은 유지됩니다.";
  }
  return typeof problem?.detail === "string" ? problem.detail : fallback;
}

export default function PreparationScreen({
  applicationId,
  loginUrl,
}: {
  applicationId: string;
  loginUrl: string;
}) {
  const [login, setLogin] = useState<LoginReadiness | null>(null);
  const [authFailed, setAuthFailed] = useState(false);
  const [authReload, setAuthReload] = useState(0);
  const [view, setView] = useState<PreparationView | null>(null);
  const [editing, setEditing] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<QuestionDraft[]>([]);
  const [loadMessage, setLoadMessage] = useState("불러오는 중입니다.");
  const [loadFailed, setLoadFailed] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [reload, setReload] = useState(0);
  const [conflict, setConflict] = useState(false);
  const [captureFile, setCaptureFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [uploadedName, setUploadedName] = useState<string | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const uploadAttempt = useRef<PreparationUploadAttempt | null>(null);
  const attachAttempt = useRef<{ body: string; id: string } | null>(null);
  const saveAttempt = useRef<{ body: string } | null>(null);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);

  const readonly = view?.submissionStatus === "SUBMITTED";
  const dirty = view ? isQuestionDraftDirty(drafts, view.questions) : false;
  const signedIn = login?.kind === "signed-in";
  const captureLocked = Boolean(readonly || dirty || busy || !signedIn || (view && view.captures.length >= MAX_CAPTURES));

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
    setView(null); setDrafts([]); setLoadFailed(false); setNotFound(false);
    setLoadMessage("불러오는 중입니다."); setConflict(false);
    async function load() {
      try {
        const response = await fetch(`/api/applications/${applicationId}/preparation`, {
          signal: abort.signal, cache: "no-store",
        });
        if (!response.ok) {
          if (response.status === 404) {
            if (!abort.signal.aborted) {
              setNotFound(true);
              setLoadFailed(true);
              setLoadMessage("지원 정보를 찾지 못했습니다.");
            }
            return;
          }
          throw new Error(response.status === 401
            ? "로그인 후 지원 준비 내용을 확인할 수 있습니다."
            : "지원 준비 내용을 불러오지 못했습니다.");
        }
        const data: unknown = await response.json();
        if (abort.signal.aborted) return;
        if (!isPreparationView(data, applicationId)) throw new Error("지원 준비 응답을 확인하지 못했습니다.");
        setView(data);
        setEditing([]);
        setDrafts(draftsFromView(data.questions));
        setLoadMessage("");
      } catch (error) {
        if (!abort.signal.aborted) {
          setLoadFailed(true);
          setLoadMessage(koreanError(error, "지원 준비 내용을 불러오지 못했습니다."));
        }
      }
    }
    void load();
    return () => abort.abort();
  }, [applicationId, reload]);

  useEffect(() => {
    if (!captureFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(captureFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [captureFile]);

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
    controller.current?.abort();
  }, [applicationId]);

  function applyLoadedView(next: PreparationView) {
    setEditing([]);
    setView(next);
    setDrafts(draftsFromView(next.questions));
    setConflict(false);
    setLoadFailed(false);
    setNotFound(false);
    setLoadMessage("");
  }

  function requestReload() {
    if (!confirmDiscardUnsavedDraft(dirty, message => window.confirm(message))) return;
    setReload(value => value + 1);
  }

  function changeCaptureFile(next: File | null) {
    generation.current += 1;
    controller.current?.abort();
    setBusy(false);
    setCaptureFile(next);
    setUploadedName(null);
    setFailed(false);
    setMessage("");
    uploadAttempt.current = next ? nextCaptureUploadAttempt(null, next, () => crypto.randomUUID()) : null;
    attachAttempt.current = null;
  }

  function updateDraft(index: number, patch: Partial<QuestionDraft>) {
    setDrafts(current => current.map((item, itemIndex) => {
      if (itemIndex !== index) return item;
      return resetConfirmedOnContentEdit(item, { ...item, ...patch });
    }));
    saveAttempt.current = null;
    setFailed(false);
    setMessage("");
    setConflict(false);
  }

  async function attachCapture(event: FormEvent) {
    event.preventDefault();
    if (!view || busy) return;
    if (readonly) {
      setFailed(true); setMessage("지원 완료된 지원의 준비 내용은 읽기만 할 수 있습니다.");
      return;
    }
    if (dirty) {
      setFailed(true); setMessage("문항을 먼저 저장한 뒤 캡처를 변경해 주세요. 작성 중인 문항은 유지됩니다.");
      return;
    }
    if (!signedIn) {
      setFailed(true); setMessage("로그인 상태를 확인한 뒤 캡처를 보관해 주세요. 선택한 파일은 유지됩니다.");
      return;
    }
    const invalid = validateSelectedCapture(captureFile);
    if (invalid || !captureFile) {
      setFailed(true); setMessage(invalid ?? "PNG 또는 JPEG 캡처 이미지를 선택해 주세요.");
      return;
    }
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("캡처를 보관하는 중입니다.");
    try {
      const attempt = nextCaptureUploadAttempt(uploadAttempt.current, captureFile, () => crypto.randomUUID());
      uploadAttempt.current = attempt;
      const uploaded = await uploadBrowserCapture(captureFile, attempt, abort.signal);
      if (current !== generation.current) return;
      uploadAttempt.current = uploaded.attempt;
      if (!uploaded.ok) {
        if (!uploaded.message) return;
        setFailed(true); setMessage(uploaded.message);
        return;
      }
      setUploadedName(`${uploaded.file.originalName} · ${formatCaptureSize(uploaded.file.size)}`);
      const draftBody = JSON.stringify({ fileId: uploaded.file.id, revision: view.revision });
      attachAttempt.current = attachAttempt.current?.body === draftBody
        ? attachAttempt.current
        : { body: draftBody, id: crypto.randomUUID() };
      const payload = captureAttachPayload(attachAttempt.current.id, uploaded.file.id, view.revision);
      if (!payload) throw new Error("캡처 연결 요청을 준비하지 못했습니다. 올린 파일은 유지됩니다.");
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(`/api/applications/${applicationId}/preparation/captures`, {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: JSON.stringify(payload),
      });
      const data = await readJson(response);
      if (current !== generation.current) return;
      if (response.status === 409 && problemOf(data)?.code === "REVISION_CONFLICT") {
        setConflict(true);
        throw new Error(mutationMessage(409, data, "캡처를 연결하지 못했습니다. 올린 파일은 유지됩니다."));
      }
      if (!response.ok) throw new Error(mutationMessage(response.status, data, "캡처를 연결하지 못했습니다. 올린 파일은 유지됩니다."));
      if (response.status !== 201 || !isCaptureCreated(data, applicationId)
        || !data.preparation.captures.some(capture => capture.file.id === uploaded.file.id)) {
        throw new Error("캡처 연결 응답을 확인하지 못했습니다. 올린 파일은 유지되며 같은 내용으로 다시 시도해 주세요.");
      }
      const applied = applyCaptureViewKeepingDraft(data.preparation, drafts, view.questions);
      if (applied.conflict) {
        setConflict(true);
        throw new Error("캡처 연결 결과의 문항이 작성 중인 내용과 다릅니다. 작성 중인 문항은 유지됩니다. 최신 내용을 다시 확인해 주세요.");
      }
      setView(applied.view);
      setDrafts(applied.drafts);
      uploadAttempt.current = null;
      attachAttempt.current = null;
      setCaptureFile(null);
      setUploadedName(null);
      setFileInputKey(value => value + 1);
      setMessage(data.preparation.automaticExtractionAvailable
        ? "캡처를 보관했습니다. 필요하면 캡처 읽기를 요청하고, 문항은 확인한 뒤 저장해 주세요."
        : "캡처를 보관했습니다. 지금은 캡처 읽기를 사용할 수 없으니 문항을 직접 입력해 주세요.");
    } catch (error) {
      if (current !== generation.current || abort.signal.aborted) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 선택한 캡처와 올린 파일은 유지됩니다."));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  async function removeCapture(capture: CaptureView) {
    if (!view || busy) return;
    if (readonly) {
      setFailed(true); setMessage("지원 완료된 지원의 준비 내용은 읽기만 할 수 있습니다.");
      return;
    }
    if (dirty) {
      setFailed(true); setMessage("문항을 먼저 저장한 뒤 캡처를 변경해 주세요. 작성 중인 문항은 유지됩니다.");
      return;
    }
    if (!window.confirm("이 캡처를 목록에서 제거할까요? 목록에서만 숨기며, 원본 파일은 삭제하지 않습니다.")) return;
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("캡처를 목록에서 제거하는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(
        `/api/applications/${applicationId}/preparation/captures/${capture.id}?revision=${view.revision}`,
        { method: "DELETE", signal: abort.signal, headers: { [csrf.headerName]: csrf.token } },
      );
      const data = await readJson(response);
      if (current !== generation.current) return;
      if (response.status === 409 && problemOf(data)?.code === "REVISION_CONFLICT") {
        setConflict(true);
        throw new Error(mutationMessage(409, data, "캡처를 제거하지 못했습니다."));
      }
      if (!response.ok) throw new Error(mutationMessage(response.status, data, "캡처를 제거하지 못했습니다."));
      if (response.status !== 200 || !isPreparationView(data, applicationId)) {
        throw new Error("캡처 제거 응답을 확인하지 못했습니다. 목록을 바꾸지 않았습니다.");
      }
      const applied = applyCaptureViewKeepingDraft(data, drafts, view.questions);
      if (applied.conflict) {
        setConflict(true);
        throw new Error("서버의 문항이 작성 중인 내용과 다릅니다. 작성 중인 문항은 유지됩니다. 최신 내용을 다시 확인해 주세요.");
      }
      setView(applied.view);
      setDrafts(applied.drafts);
      setMessage("캡처를 목록에서 제거했습니다. 원본 파일은 유지됩니다.");
    } catch (error) {
      if (current !== generation.current || abort.signal.aborted) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 캡처 목록은 그대로입니다."));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  function applySplit(parts: string[], index = drafts.length) {
    if (readonly || busy) return;
    const next = splitDrafts(drafts, index, parts, () => crypto.randomUUID());
    if (!next) return;
    setDrafts(next);
    saveAttempt.current = null;
    setFailed(false);
    setMessage("문항을 나눴습니다. 각 문항을 확인한 뒤 문항 저장을 눌러 주세요.");
    document.getElementById("question-heading")?.scrollIntoView();
    return true;
  }

  function addQuestionFromOcr(raw: string): { ok: true } | { ok: false; message: string } {
    if (readonly) {
      return { ok: false, message: "지원 완료된 지원의 문항은 읽기만 할 수 있습니다." };
    }
    if (busy) return { ok: false, message: "저장이 끝난 뒤 다시 시도해 주세요." };
    const parts = ocrPrompts(raw);
    if (parts.length > 1) {
      if (drafts.some(draft => draft.prompt.trim() === raw.trim() || parts.some(part => (extractPromptLimit(part)?.prompt ?? part) === draft.prompt.trim() || part === draft.prompt.trim()))) {
        return { ok: false, message: "이미 추가한 문항이 있습니다. 아래 문항 확인에서 기존 문항을 나누거나 빠진 부분만 선택해 주세요." };
      }
      if (!applySplit(parts)) return { ok: false, message: "최대 30문항, 문항당 5,000자까지 추가할 수 있습니다." };
      return { ok: true };
    }
    const added = addOcrPromptToDrafts(drafts, raw, () => crypto.randomUUID());
    if (!added.ok) {
      if (added.reason === "TOO_LONG") {
        return { ok: false, message: "문항 문구는 5000자를 넘을 수 없습니다. 글을 줄인 뒤 다시 넣어 주세요." };
      }
      if (added.reason === "LIMIT") {
        return { ok: false, message: "문항은 최대 30개까지입니다. 작성 중인 문항은 그대로입니다." };
      }
      return { ok: false, message: "초안에 넣을 글을 선택하거나 입력해 주세요." };
    }
    setDrafts(added.drafts);
    saveAttempt.current = null;
    setFailed(false);
    setConflict(false);
    return { ok: true };
  }

  async function saveQuestions(event: FormEvent) {
    event.preventDefault();
    if (!view || busy) return;
    if (readonly) {
      setFailed(true); setMessage("지원 완료된 지원의 준비 내용은 읽기만 할 수 있습니다.");
      return;
    }
    if (!signedIn) {
      setFailed(true); setMessage("로그인 상태를 확인한 뒤 문항을 저장해 주세요. 작성 중인 내용은 유지됩니다.");
      return;
    }
    const payload = questionsSavePayload(view.revision, drafts.map(draft => ({ ...draft, confirmed: true })));
    if (!payload) {
      setFailed(true); setMessage("문항 문구는 앞뒤 공백을 제외하고 1자 이상 5000자 이하로 입력해 주세요. 제한 값은 비우거나 1~100000 사이여야 합니다.");
      return;
    }
    const body = JSON.stringify(payload);
    saveAttempt.current = saveAttempt.current?.body === body ? saveAttempt.current : { body };
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("문항을 저장하는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(`/api/applications/${applicationId}/preparation/questions`, {
        method: "PUT",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body,
      });
      const data = await readJson(response);
      if (current !== generation.current) return;
      if (response.status === 409 && (problemOf(data)?.code === "REVISION_CONFLICT" || problemOf(data)?.code === "PREPARATION_CLOSED")) {
        setConflict(true);
        throw new Error(mutationMessage(409, data, "문항을 저장하지 못했습니다. 작성 중인 내용은 유지됩니다."));
      }
      if (!response.ok) throw new Error(mutationMessage(response.status, data, "문항을 저장하지 못했습니다. 작성 중인 내용은 유지됩니다."));
      if (response.status !== 200 || !isPreparationView(data, applicationId)) {
        throw new Error("문항 저장 응답을 확인하지 못했습니다. 작성 중인 내용은 유지되며 같은 내용으로 다시 시도해 주세요.");
      }
      if (!sameQuestionInputs(savedQuestionInputs(data.questions), payload.questions)) {
        throw new Error("저장된 문항이 요청과 다릅니다. 작성 중인 내용은 유지됩니다. 최신 내용을 다시 확인해 주세요.");
      }
      saveAttempt.current = null;
      applyLoadedView(data);
      setMessage("문항을 저장했습니다. 지원 상태는 바꾸지 않았습니다.");
    } catch (error) {
      if (current !== generation.current || abort.signal.aborted) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 작성 중인 문항은 유지됩니다. 같은 내용으로 다시 시도해 주세요."));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  return <>
    <section aria-label="로그인 상태">
      <p role="status">{authFailed ? "로그인 상태를 확인하지 못했습니다. 다시 확인해 주세요."
        : !login ? "로그인 상태를 확인하는 중입니다."
        : login.kind === "signed-in" ? `${login.displayName}님으로 로그인했습니다.`
        : login.googleConfigured ? "지원 준비를 저장하려면 먼저 로그인해 주세요."
        : "Google 로그인이 아직 준비 중입니다. 준비 후 캡처와 문항을 저장할 수 있습니다."}</p>
      {authFailed && <button type="button" onClick={() => setAuthReload(value => value + 1)}>로그인 상태 다시 확인</button>}
      {login?.kind === "signed-out" && login.googleConfigured && <p><a href={loginUrl} onClick={event => {
        if ((dirty || captureFile) && !window.confirm("로그인 페이지로 이동하면 선택한 캡처와 작성 내용이 사라집니다. 이동할까요?")) {
          event.preventDefault();
        }
      }}>Google 계정으로 로그인</a></p>}
    </section>

    <p role={loadFailed ? "alert" : "status"}>{loadMessage}</p>
    {loadFailed && !notFound && <button type="button" onClick={requestReload}>지원 준비 다시 불러오기</button>}
    {conflict && <p>
      <button type="button" disabled={busy} onClick={requestReload}>최신 준비 내용 다시 확인</button>
    </p>}

    {view && <>
      <p>{view.submissionStatus === "PREPARING" ? "준비 중" : "지원 완료"} · 준비 저장 번호 {view.revision}</p>
      {readonly && <p className="note">지원 완료된 지원의 캡처와 문항은 읽기만 할 수 있습니다.</p>}
      <p className="note">{view.automaticExtractionAvailable
        ? "캡처를 읽은 뒤 필요한 글만 문항 초안에 넣을 수 있습니다. 저장하기 전에는 문항이 바뀌지 않습니다."
        : "지금은 캡처 읽기를 사용할 수 없습니다. 캡처를 보관하고 문항을 직접 입력해 주세요."}</p>

      <section aria-labelledby="capture-heading" className="status-card">
        <h2 id="capture-heading">문항 캡처</h2>
        <p>자기소개서 문항 화면 캡처를 보관합니다. 원본은 다운로드로만 제공하며, 저장만으로 문항이 자동 입력되지 않습니다.</p>
        {view.captures.length === 0 && <p>보관한 캡처가 없습니다.</p>}
        {view.captures.map(capture => {
          const href = captureDownloadPath(capture.file.id);
          return <article key={capture.id}>
            <p>{capture.position}. {capture.file.originalName} · {formatCaptureSize(capture.file.size)}</p>
            {href ? <p><a href={href}>다운로드</a></p> : <p>다운로드할 수 없습니다.</p>}
            <CaptureOcrPanel
              applicationId={applicationId}
              capture={capture}
              preparing={view.submissionStatus === "PREPARING"}
              available={view.automaticExtractionAvailable}
              signedIn={signedIn}
              canEditQuestions={!readonly}
              questionCount={drafts.length}
              onAddQuestion={addQuestionFromOcr}
            />
            {!readonly && <p>
              <button type="button" disabled={captureLocked} onClick={() => { void removeCapture(capture); }}>
                목록에서 제거
              </button>
            </p>}
          </article>;
        })}
        {!readonly && <form onSubmit={attachCapture}>
          <p>
            <label htmlFor="capture-file">캡처 이미지</label>
            <input key={fileInputKey} id="capture-file" type="file" accept={CAPTURE_ACCEPT} disabled={captureLocked}
              onChange={event => changeCaptureFile(event.target.files?.[0] ?? null)} />
          </p>
          <p className="note">PNG 또는 JPEG, 파일당 10MB까지 올릴 수 있습니다. 올린 뒤 이 지원에 연결합니다.</p>
          {dirty && <p className="note">문항을 먼저 저장한 뒤 캡처를 올리거나 제거할 수 있습니다.</p>}
          {view.captures.length >= MAX_CAPTURES && <p className="note">캡처는 최대 20개까지 보관할 수 있습니다.</p>}
          {captureFile && <p>선택한 파일: {captureFile.name} · {formatCaptureSize(captureFile.size)}</p>}
          {previewUrl && <p>
            {/* This short-lived local object URL must stay in the browser and bypass image optimization. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={previewUrl} alt="선택한 캡처 미리보기" style={{ maxWidth: "100%", height: "auto" }} />
          </p>}
          {uploadedName && <p>올린 파일: {uploadedName}</p>}
          <button type="submit" disabled={captureLocked}>{busy ? "보관 중" : "캡처 보관"}</button>
        </form>}
      </section>

      <section aria-labelledby="question-heading" className="status-card">
        <h2 id="question-heading">문항 확인 · {drafts.length}개</h2>
        <p>캡처에서 읽은 글자 수 제한을 문항 옆에서 확인하세요. 공백 계산 기준이 없으면 미확인으로 두세요.</p>
        {readonly ? <>
          {view.questions.length === 0 && <p>저장한 문항이 없습니다.</p>}
          {view.questions.map(question => <article key={question.id}>
            <h3>{question.position}번 문항</h3>
            <p style={{ whiteSpace: "pre-wrap" }}>{question.prompt}</p>
            <p>제한: {question.limitValue === null ? "없음" : `${question.limitValue} · ${limitUnitLabel(question.limitUnit)}`}</p>
            <p>공백: {spacePolicyLabel(question.spacePolicy)}</p>
            <p>{question.confirmed ? "확인함" : "확인하지 않음"}</p>
          </article>)}
        </> : <form onSubmit={saveQuestions}>
          {drafts.length === 0 && <p>아직 문항이 없습니다. 문항을 추가하거나 빈 목록으로 중간 저장할 수 있습니다.</p>}
          {drafts.map((draft, index) => {
            const separated = ocrPrompts(draft.prompt).length === 1 ? separateLimit(draft) : draft;
            const editable = editing.includes(draft.id);
            return <fieldset data-confirmed={draft.confirmed} key={draft.id} className="status-card question-card">
            <legend>{index + 1}번 문항</legend>
            {!editable ? <div className="question-summary">
              <strong id={`prompt-summary-${draft.id}`}>{draft.prompt}</strong>
              <span>{draft.limitText ? draft.limitText + (draft.limitUnit === "BYTES" ? "바이트" : "자") : "제한 미확인"} · {spacePolicyLabel(draft.spacePolicy)}</span>
              <button type="button" disabled={busy} onClick={() => setEditing(ids => [...ids, draft.id])}>수정하기</button>
            </div> : <div className="question-fields">
            <p>
              <label htmlFor={`prompt-${draft.id}`}>문항 문구</label>
              <textarea id={`prompt-${draft.id}`} value={draft.prompt} maxLength={MAX_PROMPT_LENGTH} disabled={busy}
                rows={3} style={{ width: "100%" }}
                onChange={event => updateDraft(index, { prompt: event.target.value })} />
            </p>
            <p>
              <label htmlFor={`limit-${draft.id}`}>답변 제한</label>
              <input id={`limit-${draft.id}`} placeholder="미확인" inputMode="numeric" value={draft.limitText} disabled={busy}
                onChange={event => {
                  const limitText = event.target.value;
                  updateDraft(index, {
                    limitText,
                    limitUnit: limitText.trim() ? (draft.limitUnit === "UNKNOWN" ? "CHARACTERS" : draft.limitUnit) : "UNKNOWN",
                  });
                }} />
            </p>
            <p>
              <label htmlFor={`limit-unit-${draft.id}`}>제한 단위</label>
              <select id={`limit-unit-${draft.id}`} value={draft.limitText.trim() ? draft.limitUnit : "UNKNOWN"}
                disabled={busy || !draft.limitText.trim()}
                onChange={event => updateDraft(index, { limitUnit: event.target.value as LimitUnit })}>
                <option value="CHARACTERS">글자 수</option>
                <option value="BYTES">바이트</option>
                <option value="UNKNOWN">미확인</option>
              </select>
            </p>
            <p>
              <label htmlFor={`space-${draft.id}`}>공백 계산</label>
              <select id={`space-${draft.id}`} value={draft.spacePolicy} disabled={busy}
                onChange={event => updateDraft(index, { spacePolicy: event.target.value as SpacePolicy })}>
                <option value="UNKNOWN">미확인</option>
                <option value="INCLUDED">공백 포함</option>
                <option value="EXCLUDED">공백 제외</option>
              </select>
            </p>
            </div>}
            {separated !== draft && <button type="button" disabled={busy}
              onClick={() => updateDraft(index, { ...separated, confirmed: false })}>
              문구에서 {separated.limitText}{separated.limitUnit === "BYTES" ? "바이트" : "자"} 분리
            </button>}
            <QuestionSplit text={draft.prompt} count={drafts.length - 1} existing
              onApply={busy ? undefined : parts => applySplit(parts, index)} />
            {editable && <p className="actions">
              <button type="button" disabled={busy || index === 0} onClick={() => {
                setDrafts(current => moveQuestionDraft(current, index, -1));
                saveAttempt.current = null;
              }}>위로</button>
              <button type="button" disabled={busy || index === drafts.length - 1} onClick={() => {
                setDrafts(current => moveQuestionDraft(current, index, 1));
                saveAttempt.current = null;
              }}>아래로</button>
              <button type="button" disabled={busy} onClick={() => {
                setDrafts(current => current.filter(item => item.id !== draft.id));
                saveAttempt.current = null;
              }}>문항 삭제</button>
            </p>}
          </fieldset>;
          })}
          <p className="note">문항 저장을 누르면 위 문항의 문구와 제한을 모두 확인한 것으로 저장합니다.</p>
          <p className="actions">
            <button type="button" disabled={busy || !canAddQuestion(drafts)} onClick={() => {
              const id = crypto.randomUUID();
              setEditing(ids => [...ids, id]);
              setDrafts(current => canAddQuestion(current) ? [...current, emptyQuestionDraft(id)] : current);
              saveAttempt.current = null;
            }}>문항 추가</button>
            <button type="submit" disabled={busy || !signedIn}>{busy ? "저장 중" : "문항 저장"}</button>
          </p>
          <p className="note">문항은 최대 {MAX_QUESTIONS}개까지 저장할 수 있습니다. 저장 실패 시 작성 내용은 유지됩니다.</p>
        </form>}
      </section>
      <p role={failed ? "alert" : "status"} aria-live="polite">{message}</p>
    </>}
  </>;
}
