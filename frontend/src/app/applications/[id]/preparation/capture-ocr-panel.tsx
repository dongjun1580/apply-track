"use client";

import { ocrPrompts } from "@/lib/question-split";
import QuestionSplit from "./question-split";
import { useEffect, useRef, useState } from "react";
import { koreanError, problemOf, readCsrf, readJson } from "@/lib/browser-api";
import {
  canRequestCaptureOcr, captureExtractionCreateReplayAccepted,
  captureExtractionCreateStateAfterLoad, captureRetryAllowed, isCaptureExtractionCreateSuccessStatus,
  isConfirmedCaptureExtractionCreateFailure, nextCaptureExtractionCreateAttempt,
  shouldApplyCaptureExtractionFetch, shouldPollCaptureExtraction, type CaptureExtractionCreateAttempt,
} from "@/lib/capture-extraction-draft";
import {
  apiCaptureExtractionCreatePath, apiCaptureExtractionListPath, apiCaptureExtractionPath,
  apiCaptureExtractionPreviewPath, CAPTURE_EXTRACTION_LIST_DEFAULTS, CAPTURE_EXTRACTION_PREVIEW_DEFAULTS,
} from "@/lib/capture-extraction-query";
import { captureExtractionCreatePayload } from "@/lib/capture-extraction-request";
import {
  captureChunkCandidateId, captureExtractionFailureLabel, captureExtractionStatusLabel,
  captureExtractionWarningLabel, isCaptureExtractionPage, isCaptureExtractionPreview,
  isCaptureExtractionView, type CaptureExtractionPreview, type CaptureExtractionView,
} from "@/lib/capture-extraction-response";
import type { CaptureView } from "@/lib/preparation-response";

const POLL_MS = 1000;
const pendingCreates = new Map<string, CaptureExtractionCreateAttempt>();

function attemptKey(applicationId: string, captureId: string, retryOf: string | null): string {
  return `${applicationId}:${captureId}:${retryOf ?? ""}`;
}

function mutationMessage(status: number, data: unknown, fallback: string): string {
  const problem = problemOf(data);
  if (status === 401) return "로그인이 필요합니다. 작성 중인 문항은 유지됩니다.";
  if (status === 404) return "지원 정보 또는 캡처를 찾지 못했습니다. 작성 중인 문항은 유지됩니다.";
  if (status === 409 && problem?.code === "REQUEST_CONFLICT") {
    return "같은 요청으로 다른 내용이 이미 처리되었습니다. 기록을 다시 확인해 주세요.";
  }
  if (status === 409 && problem?.code === "EXTRACTION_IN_PROGRESS") {
    return "이 캡처의 읽기가 이미 진행 중입니다. 끝난 뒤 다시 요청해 주세요.";
  }
  if (status === 409 && problem?.code === "INVALID_RETRY") {
    return "실패한 읽기만 다시 시도할 수 있습니다.";
  }
  if (status === 409 && problem?.code === "PREPARATION_CLOSED") {
    return "지원 완료된 지원에서는 새 읽기를 시작할 수 없습니다. 이전 기록은 볼 수 있습니다.";
  }
  if (status === 413) return "이미지가 읽기 한도를 넘어 시작하지 못했습니다. 다시 캡처하거나 직접 입력해 주세요.";
  if (status === 429) return "진행 중인 읽기가 많아 새 요청을 받지 못했습니다. 잠시 후 다시 시도해 주세요.";
  if (status === 503) return "지금은 새 읽기를 시작할 수 없습니다. 문항은 직접 입력해 주세요. 이전 기록은 그대로 볼 수 있습니다.";
  return typeof problem?.detail === "string" ? problem.detail : fallback;
}

export default function CaptureOcrPanel({
  historyOnly = false,
  applicationId,
  capture,
  preparing,
  available,
  signedIn,
  canEditQuestions,
  questionCount,
  onAddQuestion,
}: {
  historyOnly?: boolean;
  applicationId: string;
  capture: CaptureView;
  preparing: boolean;
  available: boolean;
  signedIn: boolean;
  canEditQuestions: boolean;
  questionCount: number;
  onAddQuestion: (prompt: string) => { ok: true } | { ok: false; message: string };
}) {
  const [items, setItems] = useState<CaptureExtractionView[]>([]);
  const [listPage, setListPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [listMessage, setListMessage] = useState("읽기 기록을 불러오는 중입니다.");
  const [listFailed, setListFailed] = useState(false);
  const [listReload, setListReload] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [job, setJob] = useState<CaptureExtractionView | null>(null);
  const [jobMessage, setJobMessage] = useState("");
  const [jobFailed, setJobFailed] = useState(false);
  const [jobReload, setJobReload] = useState(0);
  const [preview, setPreview] = useState<CaptureExtractionPreview | null>(null);
  const [previewPage, setPreviewPage] = useState(0);
  const [previewMessage, setPreviewMessage] = useState("");
  const [previewFailed, setPreviewFailed] = useState(false);
  const [previewReload, setPreviewReload] = useState(0);
  const [chunkDrafts, setChunkDrafts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [createPending, setCreatePending] = useState(false);
  const [retryPending, setRetryPending] = useState(false);
  const createAttempt = useRef<CaptureExtractionCreateAttempt | null>(null);
  const retryAttempt = useRef<CaptureExtractionCreateAttempt | null>(null);
  const lastPolledStatus = useRef<CaptureExtractionView["status"] | null>(null);
  const listGeneration = useRef(0);
  const jobGeneration = useRef(0);
  const previewGeneration = useRef(0);
  const mutationGeneration = useRef(0);
  const mutationController = useRef<AbortController | null>(null);
  const loadedSource = useRef<string | null>(null);
  const jobRef = useRef<CaptureExtractionView | null>(null);

  const sourceKey = `${applicationId}:${capture.id}`;
  const requestAllowed = canRequestCaptureOcr({ preparing, available });
  jobRef.current = job;

  useEffect(() => {
    const sourceChanged = loadedSource.current !== null && loadedSource.current !== sourceKey;
    loadedSource.current = sourceKey;
    mutationGeneration.current += 1;
    mutationController.current?.abort();
    setBusy(false);
    setFailed(false);
    setMessage("");
    setSelectedId(null);
    setJob(null);
    setPreview(null);
    setPreviewPage(0);
    setChunkDrafts({});
    setListPage(0);
    const restoredCreate = pendingCreates.get(attemptKey(applicationId, capture.id, null)) ?? null;
    createAttempt.current = captureExtractionCreateStateAfterLoad({
      sourceChanged, attempt: sourceChanged ? restoredCreate : (createAttempt.current ?? restoredCreate),
    }).attempt ?? restoredCreate;
    retryAttempt.current = null;
    setCreatePending(createAttempt.current !== null);
    setRetryPending(false);
    lastPolledStatus.current = null;
  }, [applicationId, capture.id, sourceKey]);

  useEffect(() => {
    const abort = new AbortController();
    const current = ++listGeneration.current;
    setListFailed(false);
    setListMessage("읽기 기록을 불러오는 중입니다.");
    async function loadList() {
      try {
        const response = await fetch(
          apiCaptureExtractionListPath(applicationId, {
            captureId: capture.id, page: listPage, size: CAPTURE_EXTRACTION_LIST_DEFAULTS.size,
          }),
          { signal: abort.signal, cache: "no-store" },
        );
        if (!shouldApplyCaptureExtractionFetch({
          generation: current, currentGeneration: listGeneration.current, aborted: abort.signal.aborted,
        })) return;
        if (!response.ok) {
          throw new Error(response.status === 401
            ? "로그인 후 캡처 읽기 기록을 확인할 수 있습니다."
            : response.status === 404 ? "지원 정보 또는 캡처를 찾지 못했습니다."
            : "읽기 기록을 불러오지 못했습니다.");
        }
        const data: unknown = await response.json();
        if (!shouldApplyCaptureExtractionFetch({
          generation: current, currentGeneration: listGeneration.current, aborted: abort.signal.aborted,
        })) return;
        if (!isCaptureExtractionPage(data, { applicationId, captureId: capture.id }) || data.page !== listPage) {
          throw new Error("읽기 기록 응답을 확인하지 못했습니다.");
        }
        setItems(data.items);
        setTotalPages(data.totalPages);
        setListMessage(data.items.length ? "" : "아직 이 캡처의 읽기 기록이 없습니다.");
        setSelectedId(currentId => currentId ?? (data.items[0]?.id ?? null));
      } catch (error) {
        if (!shouldApplyCaptureExtractionFetch({
          generation: current, currentGeneration: listGeneration.current, aborted: abort.signal.aborted,
        })) return;
        setListFailed(true);
        setItems([]);
        setTotalPages(0);
        setListMessage(koreanError(error, "읽기 기록을 불러오지 못했습니다."));
      }
    }
    void loadList();
    return () => abort.abort();
  }, [applicationId, capture.id, listPage, listReload]);

  useEffect(() => {
    if (!selectedId) {
      setJob(null);
      setJobFailed(false);
      setJobMessage("");
      retryAttempt.current = null;
      setRetryPending(false);
      lastPolledStatus.current = null;
      return;
    }
    const jobId = selectedId;
    const restoredRetry = pendingCreates.get(attemptKey(applicationId, capture.id, jobId)) ?? null;
    retryAttempt.current = restoredRetry;
    setRetryPending(restoredRetry !== null);
    lastPolledStatus.current = null;
    const abort = new AbortController();
    const current = ++jobGeneration.current;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;
    setJobFailed(false);
    setJobMessage(jobRef.current?.id === jobId ? "최신 상태를 확인하는 중입니다." : "읽기 상태를 불러오는 중입니다.");

    async function loadJob() {
      try {
        const response = await fetch(apiCaptureExtractionPath(applicationId, jobId), {
          signal: abort.signal, cache: "no-store",
        });
        if (!shouldApplyCaptureExtractionFetch({
          generation: current, currentGeneration: jobGeneration.current, aborted: abort.signal.aborted || stopped,
        })) return;
        if (!response.ok) {
          throw new Error(response.status === 401
            ? "로그인 후 읽기 상태를 확인할 수 있습니다."
            : response.status === 404 ? "읽기 기록을 찾지 못했습니다."
            : "읽기 상태를 불러오지 못했습니다.");
        }
        const data: unknown = await response.json();
        if (!shouldApplyCaptureExtractionFetch({
          generation: current, currentGeneration: jobGeneration.current, aborted: abort.signal.aborted || stopped,
        })) return;
        if (!isCaptureExtractionView(data, { applicationId, captureId: capture.id, extractionId: jobId })) {
          throw new Error("읽기 상태 응답을 확인하지 못했습니다.");
        }
        setJob(data);
        setJobFailed(false);
        setJobMessage("");
        const wasPolling = shouldPollCaptureExtraction(lastPolledStatus.current);
        lastPolledStatus.current = data.status;
        if (shouldPollCaptureExtraction(data.status) && !stopped && !abort.signal.aborted) {
          timer = setTimeout(() => { void loadJob(); }, POLL_MS);
        } else if (wasPolling) {
          setListReload(value => value + 1);
        }
      } catch (error) {
        if (!shouldApplyCaptureExtractionFetch({
          generation: current, currentGeneration: jobGeneration.current, aborted: abort.signal.aborted || stopped,
        })) return;
        setJobFailed(true);
        setJobMessage(koreanError(error, "읽기 상태를 불러오지 못했습니다."));
      }
    }

    void loadJob();
    return () => {
      stopped = true;
      abort.abort();
      if (timer) clearTimeout(timer);
    };
  }, [applicationId, capture.id, selectedId, jobReload]);

  useEffect(() => {
    if (!job || job.status !== "SUCCEEDED" || job.id !== selectedId) {
      setPreview(null);
      setPreviewFailed(false);
      setPreviewMessage(job && job.status !== "SUCCEEDED" ? "읽기가 끝난 뒤에 내용을 볼 수 있습니다." : "");
      return;
    }
    const abort = new AbortController();
    const current = ++previewGeneration.current;
    const previewJobId = job.id;
    setPreview(null);
    setPreviewFailed(false);
    setPreviewMessage("읽은 내용을 불러오는 중입니다.");
    async function loadPreview() {
      try {
        const response = await fetch(
          apiCaptureExtractionPreviewPath(applicationId, previewJobId, {
            page: previewPage, size: CAPTURE_EXTRACTION_PREVIEW_DEFAULTS.size,
          }),
          { signal: abort.signal, cache: "no-store" },
        );
        if (!shouldApplyCaptureExtractionFetch({
          generation: current, currentGeneration: previewGeneration.current, aborted: abort.signal.aborted,
        })) return;
        if (!response.ok) {
          throw new Error(response.status === 409
            ? "아직 미리보기를 열 수 없습니다."
            : "읽은 내용을 불러오지 못했습니다.");
        }
        const data: unknown = await response.json();
        if (!shouldApplyCaptureExtractionFetch({
          generation: current, currentGeneration: previewGeneration.current, aborted: abort.signal.aborted,
        })) return;
        if (!isCaptureExtractionPreview(data, {
          extractionId: previewJobId, captureId: capture.id, page: previewPage,
          size: CAPTURE_EXTRACTION_PREVIEW_DEFAULTS.size,
        })) {
          throw new Error("미리보기 응답을 확인하지 못했습니다.");
        }
        setPreview(data);
        setChunkDrafts(currentDrafts => {
          const next = { ...currentDrafts };
          for (const item of data.items) {
            const key = captureChunkCandidateId(previewJobId, item.position);
            if (next[key] === undefined) next[key] = item.text;
          }
          return next;
        });
        setPreviewMessage(data.items.length ? "" : "이 페이지에 표시할 내용이 없습니다.");
      } catch (error) {
        if (!shouldApplyCaptureExtractionFetch({
          generation: current, currentGeneration: previewGeneration.current, aborted: abort.signal.aborted,
        })) return;
        setPreviewFailed(true);
        setPreview(null);
        setPreviewMessage(koreanError(error, "읽은 내용을 불러오지 못했습니다."));
      }
    }
    void loadPreview();
    return () => abort.abort();
  }, [applicationId, capture.id, selectedId, previewPage, previewReload, job?.id, job?.status]);

  useEffect(() => () => {
    listGeneration.current += 1;
    jobGeneration.current += 1;
    previewGeneration.current += 1;
    mutationGeneration.current += 1;
    mutationController.current?.abort();
  }, [applicationId, capture.id]);

  async function submitCreate(retryOf: string | null) {
    if (historyOnly || busy) return;
    if (!preparing) {
      setFailed(true); setMessage("지원 완료된 지원에서는 새 읽기를 시작할 수 없습니다. 이전 기록은 볼 수 있습니다.");
      return;
    }
    if (!available && retryOf === null && createAttempt.current === null
      && !pendingCreates.has(attemptKey(applicationId, capture.id, null))) {
      setFailed(true); setMessage("지금은 캡처 읽기를 사용할 수 없습니다. 문항을 직접 입력해 주세요.");
      return;
    }
    if (!signedIn) {
      setFailed(true); setMessage("로그인 상태를 확인한 뒤 읽기를 요청해 주세요.");
      return;
    }
    const previous = retryOf
      ? (retryAttempt.current ?? pendingCreates.get(attemptKey(applicationId, capture.id, retryOf)) ?? null)
      : (createAttempt.current ?? pendingCreates.get(attemptKey(applicationId, capture.id, null)) ?? null);
    const attempt = nextCaptureExtractionCreateAttempt(
      previous, applicationId, capture.id, retryOf, () => crypto.randomUUID(),
    );
    const payload = attempt ? captureExtractionCreatePayload(attempt.requestId, attempt.retryOf) : null;
    if (!attempt || !payload) {
      setFailed(true); setMessage("읽기 요청을 준비하지 못했습니다.");
      return;
    }
    if (retryOf) retryAttempt.current = attempt;
    else createAttempt.current = attempt;
    pendingCreates.set(attemptKey(applicationId, capture.id, retryOf), attempt);
    if (retryOf) setRetryPending(true);
    else setCreatePending(true);
    const current = ++mutationGeneration.current;
    mutationController.current?.abort();
    const abort = new AbortController();
    mutationController.current = abort;
    setBusy(true); setFailed(false); setMessage(retryOf ? "실패한 읽기를 다시 요청하는 중입니다." : "캡처 읽기를 요청하는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      if (!shouldApplyCaptureExtractionFetch({
        generation: current, currentGeneration: mutationGeneration.current, aborted: abort.signal.aborted,
      })) return;
      const response = await fetch(apiCaptureExtractionCreatePath(applicationId, capture.id), {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: JSON.stringify(payload),
      });
      if (!shouldApplyCaptureExtractionFetch({
        generation: current, currentGeneration: mutationGeneration.current, aborted: abort.signal.aborted,
      })) return;
      const data = await readJson(response);
      if (!shouldApplyCaptureExtractionFetch({
        generation: current, currentGeneration: mutationGeneration.current, aborted: abort.signal.aborted,
      })) return;
      const problem = problemOf(data);
      if (!isCaptureExtractionCreateSuccessStatus(response.status)) {
        if (isConfirmedCaptureExtractionCreateFailure(response.status, problem?.code)) {
          if (retryOf) retryAttempt.current = null;
          else createAttempt.current = null;
          pendingCreates.delete(attemptKey(applicationId, capture.id, retryOf));
          if (retryOf) setRetryPending(false);
          else setCreatePending(false);
        }
        throw new Error(mutationMessage(response.status, data, "읽기를 시작하지 못했습니다. 이전 기록과 작성 중인 문항은 유지됩니다."));
      }
      if (!isCaptureExtractionView(data, { applicationId, captureId: capture.id })
        || !captureExtractionCreateReplayAccepted(data, attempt)) {
        throw new Error("읽기 요청 응답을 확인하지 못했습니다. 같은 요청으로 다시 시도해 주세요.");
      }
      if (retryOf) retryAttempt.current = null;
      else createAttempt.current = null;
      pendingCreates.delete(attemptKey(applicationId, capture.id, retryOf));
      if (retryOf) setRetryPending(false);
      else setCreatePending(false);
      setSelectedId(data.id);
      setPreviewPage(0);
      setListReload(value => value + 1);
      setJobReload(value => value + 1);
      setMessage(response.status === 200 ? "이전 요청의 현재 상태를 확인했습니다." : "읽기 요청을 받았습니다.");
    } catch (error) {
      if (!shouldApplyCaptureExtractionFetch({
        generation: current, currentGeneration: mutationGeneration.current, aborted: abort.signal.aborted,
      })) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 같은 요청으로 다시 시도해 주세요. 작성 중인 문항은 유지됩니다."));
    } finally {
      if (current === mutationGeneration.current) setBusy(false);
    }
  }

  function applyChunk(position: number, selectedOnly: boolean, field: HTMLTextAreaElement | null) {
    if (historyOnly) return;
    if (!job) return;
    const key = captureChunkCandidateId(job.id, position);
    const raw = selectedOnly && field
      ? field.value.slice(field.selectionStart, field.selectionEnd)
      : (chunkDrafts[key] ?? "");
    const added = onAddQuestion(raw);
    if (!added.ok) {
      setFailed(true);
      setMessage(added.message);
      return;
    }
    setFailed(false);
    setMessage("읽은 글을 문항별로 추가했습니다. 저장하기 전에는 서버에 반영되지 않습니다.");
  }

  const sourceHidden = items.some(item => item.sourceHidden) || job?.sourceHidden === true;
  const showRequest = !historyOnly && preparing && !sourceHidden && (requestAllowed || createPending);
  const showRetry = !historyOnly && Boolean(job && job.status === "FAILED" && preparing && !job.sourceHidden
    && (captureRetryAllowed(job, { preparing, available }) || retryPending));
  const canEditOcrDraft = !historyOnly && canEditQuestions;

  return <section className="status-card ocr-panel" aria-labelledby={`ocr-${capture.id}`}>
    <h3 id={`ocr-${capture.id}`}>캡처 읽기</h3>
    {!historyOnly && !available && <p className="note">지금은 캡처 읽기를 사용할 수 없습니다. 문항을 직접 입력해 주세요. 이전 읽기 기록은 볼 수 있습니다.</p>}
    {!historyOnly && available && preparing && <p className="note">읽은 글은 바로 문항이 되지 않습니다. 내용을 고친 뒤 초안에 넣고, 문항 저장으로 반영합니다.</p>}
    {!historyOnly && !preparing && <p className="note">지원 완료된 지원에서는 이전 읽기 기록만 볼 수 있습니다.</p>}
    {sourceHidden && <p className="note">이 캡처는 목록에서 숨겨져 있습니다. 이전 읽기 기록만 볼 수 있습니다.</p>}

    {showRequest && <p>
      <button type="button" disabled={busy || !signedIn} onClick={() => { void submitCreate(null); }}>
        {busy ? "요청 중" : createPending ? "같은 요청 다시 보내기" : "이 캡처 읽기"}
      </button>
    </p>}

    <p role={listFailed ? "alert" : "status"}>{listMessage}</p>
    {listFailed && <button type="button" onClick={() => setListReload(value => value + 1)}>기록 다시 불러오기</button>}
    {!listFailed && items.map(item => <article key={item.id}>
      <p>{captureExtractionStatusLabel(item.status)}</p>
      {item.status === "FAILED" && item.failureCode && <p>{captureExtractionFailureLabel(item.failureCode)}</p>}
      <p>
        <button type="button" onClick={() => {
          setSelectedId(item.id);
          setPreviewPage(0);
        }}>결과 보기</button>
      </p>
    </article>)}
    <nav aria-label="캡처 읽기 기록 페이지">
      {listPage > 0
        ? <button type="button" onClick={() => setListPage(page => page - 1)}>이전</button>
        : <span>이전</span>}
      <span> {listPage + 1} 페이지 </span>
      {listPage + 1 < totalPages
        ? <button type="button" onClick={() => setListPage(page => page + 1)}>다음</button>
        : <span>다음</span>}
    </nav>

    {job && <>
      <p role={jobFailed ? "alert" : "status"}>{jobMessage}</p>
      {jobFailed && <button type="button" onClick={() => setJobReload(value => value + 1)}>상태 다시 불러오기</button>}
      <p>{captureExtractionStatusLabel(job.status)}</p>
      {job.status === "FAILED" && job.failureCode && <p role="alert">{captureExtractionFailureLabel(job.failureCode)}</p>}
      {job.status === "SUCCEEDED" && <>
        <p>글자 수 {job.charCount}</p>
        {job.warnings.map(code => <p key={code} className="note">{captureExtractionWarningLabel(code)}</p>)}
      </>}

      {job.status === "SUCCEEDED" && <section aria-labelledby={`preview-${job.id}`}>
        <h4 id={`preview-${job.id}`}>읽은 내용</h4>
        {canEditOcrDraft
          ? <p className="note" id={`ocr-question-guide-${job.id}`}>여러 문항이 감지되면 나눠서 추가할 수 있습니다. 필요한 부분만 드래그해 추가해도 됩니다.</p>
          : <p className="note">문항을 자동으로 나누지 않습니다. 읽은 원문만 확인할 수 있습니다.</p>}
        <p role={previewFailed ? "alert" : "status"}>{previewMessage}</p>
        {previewFailed && <button type="button" onClick={() => setPreviewReload(value => value + 1)}>내용 다시 불러오기</button>}
        {preview && preview.items.map(item => {
          const key = captureChunkCandidateId(job.id, item.position);
          return <article key={key} className="ocr-chunk">
            <h5>{item.position}번째 부분</h5>
            {canEditOcrDraft
              ? <details className="ocr-original">
                <summary>읽은 원문 보기</summary>
                <pre>{item.text}</pre>
              </details>
              : <pre className="ocr-readonly-text">{item.text}</pre>}
            {canEditOcrDraft && <div className="ocr-chunk-field">
              <label htmlFor={`ocr-chunk-${key}`}>초안에 넣을 글</label>
              <textarea
                id={`ocr-chunk-${key}`}
                value={chunkDrafts[key] ?? item.text}
                rows={10}
                aria-describedby={`ocr-question-guide-${job.id}`}
                onChange={event => setChunkDrafts(current => ({ ...current, [key]: event.target.value }))}
              />
            </div>}
            {canEditOcrDraft && <QuestionSplit text={chunkDrafts[key] ?? item.text}
              count={questionCount} onApply={() => applyChunk(item.position, false, null)} />}
            {canEditOcrDraft && <p className="actions ocr-chunk-actions">
              <button type="button" onClick={event => {
                const field = event.currentTarget.form?.querySelector(`#ocr-chunk-${CSS.escape(key)}`) as HTMLTextAreaElement | null
                  ?? document.getElementById(`ocr-chunk-${key}`) as HTMLTextAreaElement | null;
                applyChunk(item.position, true, field);
              }}>선택한 부분만 추가</button>
              {ocrPrompts(chunkDrafts[key] ?? item.text).length === 1 &&
                <button type="button" onClick={() => applyChunk(item.position, false, null)}>문항 추가</button>}
            </p>}
          </article>;
        })}
        {canEditOcrDraft && <p className="note">현재 {questionCount}/30문항 · 문항당 최대 5,000자</p>}
        <nav aria-label="읽은 내용 페이지">
          {previewPage > 0
            ? <button type="button" onClick={() => setPreviewPage(page => page - 1)}>이전</button>
            : <span>이전</span>}
          <span> {previewPage + 1} 페이지 </span>
          {preview && previewPage + 1 < preview.totalPages
            ? <button type="button" onClick={() => setPreviewPage(page => page + 1)}>다음</button>
            : <span>다음</span>}
        </nav>
      </section>}

      {job.status === "FAILED" && showRetry && <p>
        <button type="button" disabled={busy || !signedIn} onClick={() => { void submitCreate(job.id); }}>
          {busy ? "요청 중" : retryPending ? "같은 다시 읽기 요청 보내기" : "이 캡처 다시 읽기"}
        </button>
      </p>}
    </>}

    <p role={failed ? "alert" : "status"} aria-live="polite">{message}</p>
  </section>;
}
