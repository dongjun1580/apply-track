"use client";

import Link from "next/link";
import { withDocumentReturn, type DocumentReturn } from "@/lib/document-return";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { koreanError, problemOf, readCsrf, readJson } from "@/lib/browser-api";
import { fileDownloadPath, formatFileSize } from "@/lib/document-response";
import {
  extractionCreateReplayAccepted, isConfirmedExtractionCreateFailure, isExtractionCreateSuccessStatus,
  nextExtractionCreateAttempt, retryAllowed, reviewCheckboxAfterUpdate, shouldApplyExtractionFetch,
  shouldApplyExtractionJobView, shouldPollExtraction, type ExtractionCreateAttempt,
} from "@/lib/document-extraction-draft";
import {
  apiExtractionCreatePath, apiExtractionPath, apiExtractionPreviewPath, apiExtractionReviewPath,
  extractionDetailHref, extractionListHref, EXTRACTION_PREVIEW_DEFAULTS,
} from "@/lib/document-extraction-query";
import { extractionCreatePayload, extractionReviewPayload } from "@/lib/document-extraction-request";
import {
  extractionFailureLabel, extractionStatusLabel, extractionWarningLabel, isExtractionPreview,
  isExtractionView, type ExtractionPreview, type ExtractionView,
} from "@/lib/document-extraction-response";
import { loginReadiness, type LoginReadiness } from "@/lib/login-readiness";

const POLL_MS = 1000;
const pendingRetryAttempts = new Map<string, ExtractionCreateAttempt>();

function mutationMessage(status: number, data: unknown, fallback: string): string {
  const problem = problemOf(data);
  if (status === 401) return "로그인이 필요합니다. 확인 중인 내용은 유지됩니다.";
  if (status === 404) return "읽기 기록을 찾지 못했습니다.";
  if (status === 409 && problem?.code === "REVISION_CONFLICT") {
    return "다른 확인이 있어 저장하지 못했습니다. 화면을 다시 확인해 주세요.";
  }
  if (status === 409 && problem?.code === "EXTRACTION_NOT_SUCCEEDED") {
    return "읽기가 끝난 뒤에만 검토할 수 있습니다.";
  }
  if (status === 409 && problem?.code === "INVALID_RETRY") {
    return "실패한 읽기만 다시 시도할 수 있습니다.";
  }
  if (status === 409 && problem?.code === "EXTRACTION_IN_PROGRESS") {
    return "이 버전의 읽기가 이미 진행 중입니다.";
  }
  if (status === 409 && problem?.code === "REQUEST_CONFLICT") {
    return "같은 요청으로 다른 내용이 이미 처리되었습니다.";
  }
  if (status === 429) return "진행 중인 읽기가 많아 새 요청을 받지 못했습니다.";
  if (status === 503) return "지금은 새 읽기를 시작할 수 없습니다. 현재 기록은 그대로 둡니다.";
  return typeof problem?.detail === "string" ? problem.detail : fallback;
}

export function InvalidExtractionPreview({ extractionId, documentReturn }: {
  extractionId: string;
  documentReturn: DocumentReturn | null;
}) {
  return <section className="status-card">
    <p role="alert">미리보기 페이지 주소가 올바르지 않습니다.</p>
    <p><Link href={withDocumentReturn(extractionDetailHref(extractionId), documentReturn)}>첫 페이지로 이동</Link></p>
  </section>;
}

export default function ExtractionDetailScreen({
  extractionId,
  previewPage,
  loginUrl,
  documentReturn,
}: {
  extractionId: string;
  previewPage: number;
  loginUrl: string;
  documentReturn: DocumentReturn | null;
}) {
  const router = useRouter();
  const [login, setLogin] = useState<LoginReadiness | null>(null);
  const [authFailed, setAuthFailed] = useState(false);
  const [authReload, setAuthReload] = useState(0);
  const [job, setJob] = useState<ExtractionView | null>(null);
  const [jobMessage, setJobMessage] = useState("불러오는 중입니다.");
  const [jobFailed, setJobFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [preview, setPreview] = useState<ExtractionPreview | null>(null);
  const [previewMessage, setPreviewMessage] = useState("");
  const [previewFailed, setPreviewFailed] = useState(false);
  const [previewReload, setPreviewReload] = useState(0);
  const [previewView, setPreviewView] = useState<"readable" | "original">("readable");
  const [checked, setChecked] = useState(false);
  const [reviewBusy, setReviewBusy] = useState(false);
  const [retryBusy, setRetryBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [retryPending, setRetryPending] = useState(false);
  const retryAttempt = useRef<ExtractionCreateAttempt | null>(null);
  const jobGeneration = useRef(0);
  const previewGeneration = useRef(0);
  const reviewGeneration = useRef(0);
  const retryGeneration = useRef(0);
  const reviewController = useRef<AbortController | null>(null);
  const retryController = useRef<AbortController | null>(null);
  const loadedJobId = useRef<string | null>(null);
  const appliedJobId = useRef<string | null>(null);
  const appliedRevision = useRef<number | null>(null);
  const checkedRef = useRef(false);
  const jobRef = useRef<ExtractionView | null>(null);
  const jobAbort = useRef<AbortController | null>(null);

  const signedIn = login?.kind === "signed-in";
  checkedRef.current = checked;
  jobRef.current = job;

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
        const sessionBody: unknown = await (session.ok ? session.json() : Promise.resolve(null));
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
    jobAbort.current = abort;
    const current = ++jobGeneration.current;
    const jobChanged = loadedJobId.current !== null && loadedJobId.current !== extractionId;
    const firstLoad = loadedJobId.current === null;
    loadedJobId.current = extractionId;
    if (jobChanged || firstLoad) {
      reviewGeneration.current += 1;
      retryGeneration.current += 1;
      reviewController.current?.abort();
      retryController.current?.abort();
      setReviewBusy(false);
      setRetryBusy(false);
      retryAttempt.current = pendingRetryAttempts.get(extractionId) ?? null;
      setRetryPending(retryAttempt.current !== null);
      setFailed(false);
      setMessage("");
      setJob(null);
      setChecked(false);
      appliedJobId.current = null;
      appliedRevision.current = null;
    }
    setJobFailed(false);
    setJobMessage(jobRef.current && !jobChanged ? "최신 상태를 확인하는 중입니다." : "불러오는 중입니다.");
    let timer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;

    async function loadJob() {
      try {
        const response = await fetch(apiExtractionPath(extractionId), { signal: abort.signal, cache: "no-store" });
        if (!shouldApplyExtractionFetch({
          generation: current, currentGeneration: jobGeneration.current, aborted: abort.signal.aborted || stopped,
        })) return;
        if (!response.ok) {
          throw new Error(response.status === 401
            ? "로그인 후 읽기 상태를 확인할 수 있습니다."
            : response.status === 404 ? "읽기 기록을 찾지 못했습니다."
            : "읽기 상태를 불러오지 못했습니다.");
        }
        const data: unknown = await response.json();
        if (!shouldApplyExtractionFetch({
          generation: current, currentGeneration: jobGeneration.current, aborted: abort.signal.aborted || stopped,
        })) return;
        if (!isExtractionView(data, { extractionId })) {
          throw new Error("읽기 상태 응답을 확인하지 못했습니다.");
        }
        const previousJobId = appliedJobId.current;
        if (!shouldApplyExtractionJobView({
          generation: current, currentGeneration: jobGeneration.current, aborted: abort.signal.aborted || stopped,
          incomingId: data.id, incomingRevision: data.revision,
          currentId: appliedJobId.current, currentRevision: appliedRevision.current,
        })) {
          if (shouldApplyExtractionFetch({
            generation: current, currentGeneration: jobGeneration.current, aborted: abort.signal.aborted || stopped,
          })) setJobMessage("");
          return;
        }
        if (!shouldApplyExtractionJobView({
          generation: current, currentGeneration: jobGeneration.current, aborted: abort.signal.aborted || stopped,
          incomingId: data.id, incomingRevision: data.revision,
          currentId: appliedJobId.current, currentRevision: appliedRevision.current,
        })) {
          if (shouldApplyExtractionFetch({
            generation: current, currentGeneration: jobGeneration.current, aborted: abort.signal.aborted || stopped,
          })) setJobMessage("");
          return;
        }
        appliedJobId.current = data.id;
        appliedRevision.current = data.revision;
        setJob(data);
        setJobFailed(false);
        setJobMessage("");
        setChecked(reviewCheckboxAfterUpdate({
          previousJobId,
          nextJobId: data.id,
          previousChecked: checkedRef.current,
          reviewSucceeded: false,
          serverReviewed: data.reviewed,
        }));
        if (shouldPollExtraction(data.status) && !stopped && !abort.signal.aborted) {
          timer = setTimeout(() => { void loadJob(); }, POLL_MS);
        }
      } catch (error) {
        if (!shouldApplyExtractionFetch({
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
  }, [extractionId, reload]);

  useEffect(() => {
    if (!job || job.status !== "SUCCEEDED" || job.id !== extractionId) {
      setPreview(null);
      setPreviewFailed(false);
      setPreviewMessage(job && job.status !== "SUCCEEDED" ? "읽기가 끝난 뒤에 내용을 볼 수 있습니다." : "");
      return;
    }
    const abort = new AbortController();
    const current = ++previewGeneration.current;
    setPreview(null);
    setPreviewFailed(false);
    setPreviewMessage("읽은 내용을 불러오는 중입니다.");
    async function loadPreview() {
      try {
        const response = await fetch(
          apiExtractionPreviewPath(extractionId, { page: previewPage, size: EXTRACTION_PREVIEW_DEFAULTS.size }),
          { signal: abort.signal, cache: "no-store" },
        );
        if (!shouldApplyExtractionFetch({
          generation: current, currentGeneration: previewGeneration.current, aborted: abort.signal.aborted,
        })) return;
        if (!response.ok) {
          throw new Error(response.status === 409
            ? "아직 미리보기를 열 수 없습니다."
            : "읽은 내용을 불러오지 못했습니다.");
        }
        const data: unknown = await response.json();
        if (!shouldApplyExtractionFetch({
          generation: current, currentGeneration: previewGeneration.current, aborted: abort.signal.aborted,
        })) return;
        if (!jobRef.current || !isExtractionPreview(data, {
          extractionId, documentVersionId: jobRef.current.documentVersionId, page: previewPage,
          size: EXTRACTION_PREVIEW_DEFAULTS.size,
        })) {
          throw new Error("미리보기 응답을 확인하지 못했습니다.");
        }
        setPreview(data);
        setPreviewMessage(data.items.length ? "" : "이 페이지에 표시할 내용이 없습니다.");
      } catch (error) {
        if (!shouldApplyExtractionFetch({
          generation: current, currentGeneration: previewGeneration.current, aborted: abort.signal.aborted,
        })) return;
        setPreviewFailed(true);
        setPreview(null);
        setPreviewMessage(koreanError(error, "읽은 내용을 불러오지 못했습니다."));
      }
    }
    void loadPreview();
    return () => abort.abort();
  }, [extractionId, previewPage, previewReload, job?.id, job?.status]);

  useEffect(() => () => {
    jobGeneration.current += 1;
    previewGeneration.current += 1;
    reviewGeneration.current += 1;
    retryGeneration.current += 1;
    reviewController.current?.abort();
    retryController.current?.abort();
  }, [extractionId]);

  async function submitReview() {
    if (!job || reviewBusy || retryBusy) return;
    if (job.status !== "SUCCEEDED") {
      setFailed(true); setMessage("읽기가 끝난 뒤에만 검토할 수 있습니다.");
      return;
    }
    if (!checked) {
      setFailed(true); setMessage("원본과 읽은 내용을 확인한 뒤 검토 완료를 선택해 주세요.");
      return;
    }
    if (!signedIn) {
      setFailed(true); setMessage("로그인 상태를 확인한 뒤 검토를 저장해 주세요.");
      return;
    }
    const payload = extractionReviewPayload(job.revision);
    if (!payload) {
      setFailed(true); setMessage("검토 요청을 준비하지 못했습니다.");
      return;
    }
    const current = ++reviewGeneration.current;
    reviewController.current?.abort();
    const abort = new AbortController();
    reviewController.current = abort;
    setReviewBusy(true); setFailed(false); setMessage("검토 완료를 저장하는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      if (!shouldApplyExtractionFetch({
        generation: current, currentGeneration: reviewGeneration.current, aborted: abort.signal.aborted,
      })) return;
      const response = await fetch(apiExtractionReviewPath(extractionId), {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: JSON.stringify(payload),
      });
      if (!shouldApplyExtractionFetch({
        generation: current, currentGeneration: reviewGeneration.current, aborted: abort.signal.aborted,
      })) return;
      const data = await readJson(response);
      if (!shouldApplyExtractionFetch({
        generation: current, currentGeneration: reviewGeneration.current, aborted: abort.signal.aborted,
      })) return;
      if (!response.ok) {
        throw new Error(mutationMessage(response.status, data, "검토를 저장하지 못했습니다. 선택은 유지됩니다."));
      }
      if (response.status !== 200 || !isExtractionView(data, { extractionId }) || data.reviewed !== true) {
        throw new Error("검토 응답을 확인하지 못했습니다. 선택은 유지됩니다.");
      }
      appliedJobId.current = data.id;
      appliedRevision.current = data.revision;
      jobGeneration.current += 1;
      jobAbort.current?.abort();
      setJob(data);
      setJobFailed(false);
      setJobMessage("");
      setChecked(reviewCheckboxAfterUpdate({
        previousJobId: extractionId,
        nextJobId: data.id,
        previousChecked: checkedRef.current,
        reviewSucceeded: true,
        serverReviewed: data.reviewed,
      }));
      setMessage("읽은 내용을 검토한 것으로 저장했습니다. 자기소개서나 문항에는 반영하지 않았습니다.");
    } catch (error) {
      if (!shouldApplyExtractionFetch({
        generation: current, currentGeneration: reviewGeneration.current, aborted: abort.signal.aborted,
      })) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 검토 선택은 유지됩니다."));
    } finally {
      if (current === reviewGeneration.current) setReviewBusy(false);
    }
  }

  async function retryFailed() {
    if (!job || retryBusy || reviewBusy) return;
    if (!retryAllowed(job)) {
      setFailed(true); setMessage("실패한 읽기만 다시 시도할 수 있습니다.");
      return;
    }
    if (!signedIn) {
      setFailed(true); setMessage("로그인 상태를 확인한 뒤 다시 시도해 주세요.");
      return;
    }
    const attempt = nextExtractionCreateAttempt(
      retryAttempt.current, job.documentVersionId, job.id, () => crypto.randomUUID(),
    );
    const payload = attempt ? extractionCreatePayload(attempt.requestId, attempt.retryOf) : null;
    if (!attempt || !payload) {
      setFailed(true); setMessage("다시 읽기 요청을 준비하지 못했습니다.");
      return;
    }
    retryAttempt.current = attempt;
    pendingRetryAttempts.set(extractionId, attempt);
    setRetryPending(true);
    const current = ++retryGeneration.current;
    retryController.current?.abort();
    const abort = new AbortController();
    retryController.current = abort;
    setRetryBusy(true); setFailed(false); setMessage("실패한 읽기를 다시 요청하는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      if (!shouldApplyExtractionFetch({
        generation: current, currentGeneration: retryGeneration.current, aborted: abort.signal.aborted,
      })) return;
      const response = await fetch(apiExtractionCreatePath(job.documentVersionId), {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: JSON.stringify(payload),
      });
      if (!shouldApplyExtractionFetch({
        generation: current, currentGeneration: retryGeneration.current, aborted: abort.signal.aborted,
      })) return;
      const data = await readJson(response);
      if (!shouldApplyExtractionFetch({
        generation: current, currentGeneration: retryGeneration.current, aborted: abort.signal.aborted,
      })) return;
      const problem = problemOf(data);
      if (!isExtractionCreateSuccessStatus(response.status)) {
        if (isConfirmedExtractionCreateFailure(response.status, problem?.code)) {
          retryAttempt.current = null;
          pendingRetryAttempts.delete(extractionId);
          setRetryPending(false);
        }
        throw new Error(mutationMessage(response.status, data, "다시 읽기를 시작하지 못했습니다. 현재 기록은 유지됩니다."));
      }
      if (!isExtractionView(data, { documentVersionId: job.documentVersionId })
        || !extractionCreateReplayAccepted(data, attempt)) {
        throw new Error("다시 읽기 응답을 확인하지 못했습니다. 같은 요청으로 다시 시도해 주세요.");
      }
      retryAttempt.current = null;
      pendingRetryAttempts.delete(extractionId);
      setRetryPending(false);
      router.push(withDocumentReturn(extractionDetailHref(data.id), documentReturn));
    } catch (error) {
      if (!shouldApplyExtractionFetch({
        generation: current, currentGeneration: retryGeneration.current, aborted: abort.signal.aborted,
      })) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 같은 요청으로 다시 시도해 주세요. 현재 기록은 유지됩니다."));
    } finally {
      if (current === retryGeneration.current) setRetryBusy(false);
    }
  }

  const download = job ? fileDownloadPath(job.file.id) : null;
  const warnings = job?.status === "SUCCEEDED" ? job.warnings : preview?.warnings ?? [];

  return <>
    <section aria-label="로그인 상태">
      <p role="status">{authFailed ? "로그인 상태를 확인하지 못했습니다. 다시 확인해 주세요."
        : !login ? "로그인 상태를 확인하는 중입니다."
        : login.kind === "signed-in" ? `${login.displayName}님으로 로그인했습니다.`
        : login.googleConfigured ? "읽은 내용을 확인하려면 먼저 로그인해 주세요."
        : "Google 로그인이 아직 준비 중입니다."}</p>
      {authFailed && <button type="button" onClick={() => setAuthReload(value => value + 1)}>로그인 상태 다시 확인</button>}
      {login?.kind === "signed-out" && login.googleConfigured && <p><a href={loginUrl}>Google 계정으로 로그인</a></p>}
    </section>

    <p role={jobFailed ? "alert" : "status"}>{jobMessage}</p>
    {jobFailed && <button type="button" onClick={() => setReload(value => value + 1)}>상태 다시 불러오기</button>}

    {job && <>
      <p><Link href={withDocumentReturn(extractionListHref(job.documentVersionId), documentReturn)}>이 버전 읽기 기록</Link></p>
      <section className="status-card" aria-labelledby="job-heading">
        <h2 id="job-heading">읽기 상태</h2>
        <p>{extractionStatusLabel(job.status)}</p>
        <p>버전 {job.versionNo} · {job.file.originalName} · {formatFileSize(job.file.size)}</p>
        {download ? <p><a href={download}>원본 다운로드</a></p> : <p>원본을 내려받을 수 없습니다.</p>}
        {job.status === "FAILED" && job.failureCode && <p role="alert">{extractionFailureLabel(job.failureCode)}</p>}
        {job.status === "SUCCEEDED" && <>
          <p>글자 수 {job.charCount}{job.pageCount !== null ? ` · 원본 ${job.pageCount}쪽` : ""}</p>
          <p>{job.reviewed ? "검토를 마쳤습니다." : "아직 검토하지 않았습니다."}</p>
        </>}
        <p className="note">읽기가 끝나도 내용이 빠짐없이 옮겨졌다고 보지 않습니다. 자기소개서 자동 작성이나 문항 입력에 쓰지 않습니다.</p>
      </section>

      {(job.status === "SUCCEEDED" || warnings.length > 0) && <section className="status-card" aria-labelledby="warning-heading">
        <h2 id="warning-heading">확인할 점</h2>
        {(job.status === "SUCCEEDED" ? job.warnings : warnings).map(code =>
          <p key={code} className="note">{extractionWarningLabel(code)}</p>)}
        {job.status === "SUCCEEDED" && job.warnings.length === 0 && <>
          <p className="note">{extractionWarningLabel("LAYOUT_UNVERIFIED")}</p>
          <p className="note">{extractionWarningLabel("OCR_NOT_PERFORMED")}</p>
        </>}
      </section>}

      {job.status === "SUCCEEDED" && <section className="status-card" aria-labelledby="preview-heading">
        <h2 id="preview-heading">읽은 내용</h2>
        <p>
          <button type="button" aria-pressed={previewView === "readable"} onClick={() => setPreviewView("readable")}>읽기 편하게</button>
          {" "}
          <button type="button" aria-pressed={previewView === "original"} onClick={() => setPreviewView("original")}>추출 원문</button>
        </p>
        <p className="note">표시 간격만 바꿉니다. 원본 파일과 대조해 주세요.</p>
        <p role={previewFailed ? "alert" : "status"}>{previewMessage}</p>
        {previewFailed && <button type="button" onClick={() => setPreviewReload(value => value + 1)}>내용 다시 불러오기</button>}
        {preview && preview.items.map(item => <article key={item.position}>
          <h3>{item.position}번째 부분</h3>
          <pre style={previewView === "readable"
            ? { whiteSpace: "pre-line", lineHeight: 1.65, overflowWrap: "anywhere", margin: 0, fontFamily: "inherit" }
            : { whiteSpace: "pre-wrap", overflowWrap: "anywhere", margin: 0, fontFamily: "inherit" }}>{item.text}</pre>
        </article>)}
        <nav aria-label="미리보기 페이지">
          {previewPage > 0
            ? <Link href={withDocumentReturn(extractionDetailHref(extractionId, previewPage - 1), documentReturn)}>이전</Link>
            : <span>이전</span>}
          <span> {previewPage + 1} 페이지 </span>
          {preview && previewPage + 1 < preview.totalPages
            ? <Link href={withDocumentReturn(extractionDetailHref(extractionId, previewPage + 1), documentReturn)}>다음</Link>
            : <span>다음</span>}
        </nav>
      </section>}

      {job.status === "SUCCEEDED" && <section className="status-card" aria-labelledby="review-heading">
        <h2 id="review-heading">직접 검토</h2>
        <p>
          <label htmlFor="extraction-reviewed">
            <input id="extraction-reviewed" type="checkbox" checked={checked} disabled={reviewBusy || job.reviewed}
              onChange={event => { setChecked(event.target.checked); setFailed(false); setMessage(""); }} />
            {" "}원본과 읽은 내용을 대조해 확인했습니다.
          </label>
        </p>
        {!job.reviewed && <p>
          <button type="button" disabled={reviewBusy || retryBusy || !signedIn} onClick={() => { void submitReview(); }}>
            {reviewBusy ? "저장 중" : "검토 완료 저장"}
          </button>
        </p>}
      </section>}

      {job.status === "FAILED" && <section className="status-card" aria-labelledby="retry-heading">
        <h2 id="retry-heading">다시 읽기</h2>
        <p className="note">실패한 기록은 그대로 두고, 같은 파일 버전으로 새 읽기를 시작합니다.</p>
        <p>
          <button type="button" disabled={retryBusy || reviewBusy || !signedIn} onClick={() => { void retryFailed(); }}>
            {retryBusy ? "요청 중" : retryPending ? "같은 다시 읽기 요청 보내기" : "이 버전 다시 읽기"}
          </button>
        </p>
      </section>}

      <p role={failed ? "alert" : "status"} aria-live="polite">{message}</p>
    </>}
  </>;
}
