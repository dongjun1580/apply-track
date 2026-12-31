"use client";

import ExtractionLink from "next/link";
import Link, { useApplicationHref } from "@/app/applications/application-link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { isApplication } from "@/lib/application-response";
import { koreanError, problemOf, readCsrf, readJson } from "@/lib/browser-api";
import { formatFileSize, kindLabel } from "@/lib/document-response";
import { extractionDetailHref } from "@/lib/document-extraction-query";
import { loginReadiness, type LoginReadiness } from "@/lib/login-readiness";
import { limitUnitLabel, spacePolicyLabel } from "@/lib/preparation-response";
import {
  buildLetterGenerationCreateRequest, canImportLetterGeneration, canRetryLetterGeneration,
  canRetryLetterGenerationNow, currentGenerationConsentTarget, generationBudgetExhausted,
  generationBudgetExhaustedBanner, isConfirmedLetterGenerationCreateFailure,
  isConfirmedLetterGenerationImportFailure, isLetterGenerationPolicyChanged,
  isLetterGenerationPrivacyReviewRequired, nextLetterGenerationCreateAttempt,
  nextLetterGenerationImportAttempt, providerUnavailableBanner, retryDuplicateAckLabel,
  retryRequiresDuplicateCostAck, shouldApplyLetterGenerationFetch, storedReviewedTransmissionText,
  type LetterGenerationCreateAttempt, type LetterGenerationImportAttempt,
} from "@/lib/letter-generation-draft";
import {
  isReviewedTransmissionTextReady, retryReviewedTransmissionSeed,
} from "@/lib/letter-generation-transmission";
import GenerationPolicyPanel, { generationTransmissionConsentLabel } from "../generation-policy-panel";
import ReviewedTransmissionPanel from "../reviewed-transmission-panel";
import {
  apiLetterGenerationCapabilityPath, apiLetterGenerationCreatePath, apiLetterGenerationImportPath,
  apiLetterGenerationPath, letterGenerationJobHref, letterGenerationListHref,
} from "@/lib/letter-generation-query";
import {
  generationRequiresReviewedText, isLetterGenerationCapability, isLetterGenerationCreateSuccessStatus,
  isLetterGenerationImportSuccessStatus, isLetterGenerationView, letterGenerationFailureLabel,
  letterGenerationStatusLabel, reviewedTransmissionMaxChars, shouldPollLetterGeneration,
  type LetterGenerationCapability, type LetterGenerationView,
} from "@/lib/letter-generation-response";
import { isLetterView } from "@/lib/letter-response";
import { isPreparationView } from "@/lib/preparation-response";

const POLL_MS = 1000;

function mutationMessage(status: number, data: unknown, fallback: string): string {
  const problem = problemOf(data);
  if (status === 401) return "로그인이 필요합니다.";
  if (status === 404) return "생성 작업을 찾지 못했습니다.";
  if (status === 409 && problem?.code === "GENERATION_STALE") {
    return "현재 준비 내용이 생성 당시와 달라 가져오지 못했습니다. 새 생성 또는 직접 작성으로 이어가 주세요.";
  }
  if (status === 409 && problem?.code === "PREPARATION_CLOSED") {
    return "지원 완료된 지원에서는 수정안을 가져올 수 없습니다.";
  }
  if (status === 409 && problem?.code === "REVISION_CONFLICT") {
    return "지원 또는 준비 내용이 바뀌어 처리하지 못했습니다. 최신 내용을 다시 확인해 주세요.";
  }
  if (status === 409 && problem?.code === "REQUEST_CONFLICT") {
    return "같은 요청으로 다른 내용이 이미 처리되었습니다.";
  }
  if (status === 409 && problem?.code === "GENERATION_POLICY_CHANGED") {
    return "전송 대상이 바뀌어 생성하지 못했습니다. 현재 제공자와 모델을 다시 확인한 뒤 다시 동의해 주세요.";
  }
  if (isLetterGenerationPrivacyReviewRequired(status, problem?.code)) {
    return "전송 글에 개인정보로 보이는 값이 남아 있을 수 있습니다. 글을 다시 확인하고 가린 뒤 다시 동의해 주세요. 일치한 값은 표시하지 않습니다.";
  }
  if (status === 503) return "생성 제공자가 아직 준비되지 않았습니다. 이미 성공한 수정안은 가져올 수 있습니다.";
  return typeof problem?.detail === "string" ? problem.detail : fallback;
}

export default function LetterGenerationJobScreen({
  applicationId,
  jobId,
  loginUrl,
}: {
  applicationId: string;
  jobId: string;
  loginUrl: string;
}) {
  const router = useRouter();
  const applicationHref = useApplicationHref();
  const [login, setLogin] = useState<LoginReadiness | null>(null);
  const [authFailed, setAuthFailed] = useState(false);
  const [authReload, setAuthReload] = useState(0);
  const [job, setJob] = useState<LetterGenerationView | null>(null);
  const [capability, setCapability] = useState<LetterGenerationCapability | null>(null);
  const [parentStatus, setParentStatus] = useState<"PREPARING" | "SUBMITTED" | null>(null);
  const [applicationRevision, setApplicationRevision] = useState<number | null>(null);
  const [preparationRevision, setPreparationRevision] = useState<number | null>(null);
  const [loadMessage, setLoadMessage] = useState("불러오는 중입니다.");
  const [loadFailed, setLoadFailed] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [importRetry, setImportRetry] = useState(false);
  const [createRetry, setCreateRetry] = useState(false);
  const [duplicateCostAck, setDuplicateCostAck] = useState(false);
  const [transmissionAck, setTransmissionAck] = useState(false);
  const [incompleteAck, setIncompleteAck] = useState(false);
  const [privacyAck, setPrivacyAck] = useState(false);
  const [reviewedText, setReviewedText] = useState("");
  const [capabilityRefreshRequired, setCapabilityRefreshRequired] = useState(false);
  const [capabilityRefreshing, setCapabilityRefreshing] = useState(false);
  const importAttempt = useRef<LetterGenerationImportAttempt | null>(null);
  const createAttempt = useRef<LetterGenerationCreateAttempt | null>(null);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const loadGeneration = useRef(0);
  const capabilityGeneration = useRef(0);
  const capabilityController = useRef<AbortController | null>(null);
  const loadedKey = useRef<string | null>(null);
  const seededReviewJobId = useRef<string | null>(null);

  const signedIn = login?.kind === "signed-in";
  const canImport = canImportLetterGeneration(parentStatus, job, importRetry);
  const consentTarget = currentGenerationConsentTarget(capability);
  const requiresReviewedText = generationRequiresReviewedText(capability);
  const storedReviewText = storedReviewedTransmissionText(job);
  const reviewedReady = !requiresReviewedText || (
    isReviewedTransmissionTextReady(reviewedText, reviewedTransmissionMaxChars(capability)) && privacyAck
  );

  function resetFinalConfirmations() {
    setIncompleteAck(false);
    setTransmissionAck(false);
    setDuplicateCostAck(false);
    setPrivacyAck(false);
  }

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
    const key = `${applicationId}:${jobId}`;
    if (loadedKey.current !== key) {
      loadedKey.current = key;
      importAttempt.current = null;
      createAttempt.current = null;
      setImportRetry(false);
      setCreateRetry(false);
      setDuplicateCostAck(false);
      setTransmissionAck(false);
      setIncompleteAck(false);
      setPrivacyAck(false);
      setReviewedText("");
      setCapabilityRefreshRequired(false);
      setJob(null);
      seededReviewJobId.current = null;
    }
    const capabilityEpoch = ++capabilityGeneration.current;
    capabilityController.current?.abort();
    setCapabilityRefreshing(false);
    setLoadFailed(false); setNotFound(false); setLoadMessage("불러오는 중입니다.");
    async function load() {
      try {
        const [jobResponse, applicationResponse, preparationResponse, capabilityResponse] = await Promise.all([
          fetch(apiLetterGenerationPath(applicationId, jobId), { signal: abort.signal, cache: "no-store" }),
          fetch(`/api/applications/${applicationId}`, { signal: abort.signal, cache: "no-store" }),
          fetch(`/api/applications/${applicationId}/preparation`, { signal: abort.signal, cache: "no-store" }),
          fetch(apiLetterGenerationCapabilityPath(applicationId), { signal: abort.signal, cache: "no-store" }),
        ]);
        if (!jobResponse.ok) {
          if (jobResponse.status === 404) {
            if (!abort.signal.aborted && current === loadGeneration.current) {
              setNotFound(true); setLoadFailed(true); setLoadMessage("생성 작업을 찾지 못했습니다.");
            }
            return;
          }
          throw new Error(jobResponse.status === 401 ? "로그인 후 생성 작업을 확인할 수 있습니다." : "생성 작업을 불러오지 못했습니다.");
        }
        if (!applicationResponse.ok || !preparationResponse.ok || !capabilityResponse.ok) {
          throw new Error("지원 상태 또는 생성 가능 여부를 불러오지 못했습니다.");
        }
        const jobData: unknown = await jobResponse.json();
        const applicationData: unknown = await applicationResponse.json();
        const preparationData: unknown = await preparationResponse.json();
        const capabilityData: unknown = await capabilityResponse.json();
        if (!shouldApplyLetterGenerationFetch({
          generation: current, currentGeneration: loadGeneration.current, aborted: abort.signal.aborted,
        })) return;
        if (!isLetterGenerationView(jobData, { applicationId, jobId })) throw new Error("생성 작업 응답을 확인하지 못했습니다.");
        if (!isApplication(applicationData) || applicationData.id !== applicationId) {
          throw new Error("지원 상태 응답을 확인하지 못했습니다.");
        }
        if (!isPreparationView(preparationData, applicationId)) throw new Error("준비 응답을 확인하지 못했습니다.");
        if (!isLetterGenerationCapability(capabilityData)) throw new Error("생성 가능 여부 응답을 확인하지 못했습니다.");
        setJob(jobData);
        setParentStatus(applicationData.submissionStatus);
        setApplicationRevision(applicationData.revision);
        setPreparationRevision(preparationData.revision);
        if (seededReviewJobId.current !== jobData.id) {
          seededReviewJobId.current = jobData.id;
          setReviewedText(retryReviewedTransmissionSeed(jobData.reviewedTransmissionText));
        }
        if (capabilityEpoch === capabilityGeneration.current) {
          setCapability(capabilityData);
          setCapabilityRefreshRequired(false);
          if (!createAttempt.current) {
            resetFinalConfirmations();
          }
        }
        setLoadMessage("");
      } catch (error) {
        if (!abort.signal.aborted && current === loadGeneration.current) {
          setLoadFailed(true);
          setLoadMessage(koreanError(error, "생성 작업을 불러오지 못했습니다."));
        }
      }
    }
    void load();
    return () => abort.abort();
  }, [applicationId, jobId, reload]);

  useEffect(() => {
    if (!shouldPollLetterGeneration(job?.status ?? null)) return;
    const timer = window.setTimeout(() => setReload(value => value + 1), POLL_MS);
    return () => window.clearTimeout(timer);
  }, [job]);

  useEffect(() => () => {
    generation.current += 1;
    loadGeneration.current += 1;
    capabilityGeneration.current += 1;
    controller.current?.abort();
    capabilityController.current?.abort();
  }, [applicationId, jobId]);

  async function refreshCapability() {
    if (capabilityRefreshing) return;
    const current = ++capabilityGeneration.current;
    capabilityController.current?.abort();
    const abort = new AbortController();
    capabilityController.current = abort;
    setCapabilityRefreshing(true);
    try {
      const response = await fetch(apiLetterGenerationCapabilityPath(applicationId), {
        signal: abort.signal, cache: "no-store",
      });
      if (!response.ok) {
        throw new Error(response.status === 401 ? "로그인 후 생성 가능 여부를 확인할 수 있습니다."
          : response.status === 404 ? "지원 정보를 찾지 못했습니다."
          : "생성 가능 여부를 불러오지 못했습니다.");
      }
      const data: unknown = await response.json();
      if (!shouldApplyLetterGenerationFetch({
        generation: current, currentGeneration: capabilityGeneration.current, aborted: abort.signal.aborted,
      })) return;
      if (!isLetterGenerationCapability(data)) throw new Error("생성 가능 여부 응답을 확인하지 못했습니다.");
      setCapability(data);
      setCapabilityRefreshRequired(false);
      if (!createAttempt.current) {
        resetFinalConfirmations();
      }
      setFailed(false);
      setMessage("현재 전송 대상을 다시 확인했습니다. 제공자와 모델을 확인한 뒤 다시 동의해 주세요.");
    } catch (error) {
      if (!shouldApplyLetterGenerationFetch({
        generation: current, currentGeneration: capabilityGeneration.current, aborted: abort.signal.aborted,
      })) return;
      setCapability(null);
      setCapabilityRefreshRequired(true);
      setFailed(true);
      setMessage(koreanError(error, "현재 전송 대상을 다시 확인하지 못했습니다. 고정된 입력은 유지됩니다."));
    } finally {
      if (current === capabilityGeneration.current) setCapabilityRefreshing(false);
    }
  }

  async function importCandidate() {
    if (!job || busy) return;
    if (!signedIn) {
      setFailed(true); setMessage("로그인 상태를 확인한 뒤 가져와 주세요.");
      return;
    }
    if (!canImportLetterGeneration(parentStatus, job, importAttempt.current !== null)) {
      setFailed(true); setMessage("준비 중인 지원의 성공한 수정안만 가져올 수 있습니다.");
      return;
    }
    importAttempt.current = nextLetterGenerationImportAttempt(importAttempt.current, crypto.randomUUID());
    if (!importAttempt.current) {
      setFailed(true); setMessage("가져오기 요청을 준비하지 못했습니다.");
      return;
    }
    setImportRetry(true);
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("수정안을 새 초안으로 가져오는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(apiLetterGenerationImportPath(applicationId, jobId), {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: importAttempt.current.body,
      });
      const data = await readJson(response);
      if (current !== generation.current) return;
      if (isConfirmedLetterGenerationImportFailure(response.status, problemOf(data)?.code)) {
        importAttempt.current = null;
        setImportRetry(false);
      }
      if (!response.ok) throw new Error(mutationMessage(response.status, data, "수정안을 가져오지 못했습니다."));
      if (!isLetterGenerationImportSuccessStatus(response.status) || !isLetterView(data, applicationId)
        || data.origin !== "AI") {
        throw new Error("가져오기 응답을 확인하지 못했습니다. 같은 요청으로 다시 시도해 주세요.");
      }
      importAttempt.current = null;
      setImportRetry(false);
      router.push(applicationHref(`/applications/${applicationId}/letters/${data.id}`));
    } catch (error) {
      if (current !== generation.current || abort.signal.aborted) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 같은 요청으로 다시 시도해 주세요."));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  async function retryGeneration() {
    if (!job || busy) return;
    if (!signedIn) {
      setFailed(true); setMessage("로그인 상태를 확인한 뒤 다시 요청해 주세요.");
      return;
    }
    if (!createAttempt.current && (!canRetryLetterGeneration(job) || parentStatus !== "PREPARING")) {
      setFailed(true); setMessage("실패한 작업만 새 요청으로 다시 시도할 수 있습니다.");
      return;
    }
    if (!createAttempt.current) {
      if (!capability?.available || !capability.policyVersion || capabilityRefreshRequired
        || generationBudgetExhausted(capability)) {
        setFailed(true); setMessage(capabilityRefreshRequired
          ? "현재 전송 대상을 다시 확인한 뒤 요청해 주세요."
          : generationBudgetExhausted(capability)
            ? "이번 달 앱 계산 예산이 남아 있지 않아 새 요청을 보낼 수 없습니다."
            : "생성 제공자가 아직 준비되지 않았습니다.");
        return;
      }
      if (!incompleteAck || !transmissionAck) {
        setFailed(true); setMessage("내용 완전성 확인과 외부 전송 동의를 각각 체크해 주세요.");
        return;
      }
      if (requiresReviewedText && !reviewedReady) {
        setFailed(true); setMessage("전송 글을 확인하고 개인정보 제거를 체크한 뒤에만 다시 요청할 수 있습니다.");
        return;
      }
      if (retryRequiresDuplicateCostAck(job) && !duplicateCostAck) {
        setFailed(true); setMessage(generationRequiresReviewedText(capability)
          ? "결과가 불확실한 작업은 이전 호출 가능성을 확인한 뒤에만 다시 요청할 수 있습니다."
          : "결과가 불확실한 작업은 추가 비용 가능성을 확인한 뒤에만 다시 요청할 수 있습니다.");
        return;
      }
      if (applicationRevision === null || preparationRevision === null) {
        setFailed(true); setMessage("현재 저장 번호를 확인한 뒤 다시 요청해 주세요.");
        return;
      }
      const payload = buildLetterGenerationCreateRequest({
        requestId: crypto.randomUUID(),
        applicationRevision,
        preparationRevision,
        inputs: job.inputs.map(input => ({
          kind: input.kind,
          documentVersionId: input.documentVersionId,
          extractionId: input.extractionId,
          reviewRevision: input.reviewRevision,
        })),
        capability,
        retryOf: job.id,
        possibleDuplicateCostAcknowledged: retryRequiresDuplicateCostAck(job) ? duplicateCostAck : false,
        reviewedTransmissionText: requiresReviewedText ? reviewedText : undefined,
        privacyConfirmed: requiresReviewedText ? privacyAck : undefined,
      });
      createAttempt.current = nextLetterGenerationCreateAttempt(null, payload);
    }
    if (!createAttempt.current) {
      setFailed(true); setMessage("재시도 요청을 준비하지 못했습니다.");
      return;
    }
    setCreateRetry(true);
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("새 생성 작업을 요청하는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(apiLetterGenerationCreatePath(applicationId), {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: createAttempt.current.body,
      });
      const data = await readJson(response);
      if (current !== generation.current) return;
      if (isConfirmedLetterGenerationCreateFailure(response.status, problemOf(data)?.code)) {
        createAttempt.current = null;
        setCreateRetry(false);
      }
      if (isLetterGenerationPolicyChanged(response.status, problemOf(data)?.code)) {
        capabilityGeneration.current += 1;
        capabilityController.current?.abort();
        setCapabilityRefreshing(false);
        resetFinalConfirmations();
        setCapability(null);
        setCapabilityRefreshRequired(true);
      }
      if (isLetterGenerationPrivacyReviewRequired(response.status, problemOf(data)?.code)) {
        setPrivacyAck(false);
        setTransmissionAck(false);
      }
      if (!response.ok) throw new Error(mutationMessage(response.status, data, "다시 생성하지 못했습니다."));
      if (!isLetterGenerationCreateSuccessStatus(response.status) || !isLetterGenerationView(data, { applicationId })) {
        throw new Error("생성 작업 응답을 확인하지 못했습니다. 같은 요청으로 다시 시도해 주세요.");
      }
      createAttempt.current = null;
      setCreateRetry(false);
      router.push(applicationHref(letterGenerationJobHref(applicationId, data.id)));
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
        : login.googleConfigured ? "수정안을 가져오려면 먼저 로그인해 주세요."
        : "Google 로그인이 아직 준비 중입니다."}</p>
      {authFailed && <button type="button" onClick={() => setAuthReload(value => value + 1)}>로그인 상태 다시 확인</button>}
      {login?.kind === "signed-out" && login.googleConfigured && <p><a href={loginUrl}>Google 계정으로 로그인</a></p>}
    </section>

    <p role={loadFailed ? "alert" : "status"}>{loadMessage}</p>
    {loadFailed && !notFound && <button type="button" onClick={() => setReload(value => value + 1)}>생성 작업 다시 불러오기</button>}

    {job && parentStatus && <>
      <p>{letterGenerationStatusLabel(job.status)} · {parentStatus === "PREPARING" ? "준비 중" : "지원 완료"}</p>
      <p>이 작업의 제공자 {job.providerName} · 모델 {job.modelName} · 정책 {job.policyVersion}</p>
      {job.status === "OUTCOME_UNKNOWN" && <p className="note">외부 응답을 확인하지 못했습니다. 자동으로 다시 호출하지 않습니다.</p>}
      {(job.status === "FAILED" || job.status === "OUTCOME_UNKNOWN") && job.failureCode
        && <p className="note">{letterGenerationFailureLabel(job.failureCode)}</p>}
      {capabilityRefreshRequired && !capability ? <p role="alert">전송 대상이 바뀌었습니다. 현재 제공자와 모델을 다시 확인하기 전에는 새 요청을 보낼 수 없습니다.</p>
        : <>
          {providerUnavailableBanner(capability) && <p role="alert">{providerUnavailableBanner(capability)}</p>}
          {generationBudgetExhaustedBanner(capability) && <p role="alert">{generationBudgetExhaustedBanner(capability)}</p>}
        </>}

      <GenerationPolicyPanel capability={capability} />

      {storedReviewText !== null && <details className="status-card">
        <summary>이 작업에서 확인한 전송문</summary>
        <p className="note">생성 요청에 저장한 글입니다. 실제 전송 여부는 작업 상태로 확인해 주세요.</p>
        <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{storedReviewText}</pre>
      </details>}

      <section className="status-card" aria-labelledby="job-posting-heading">
        <h2 id="job-posting-heading">고정된 공고</h2>
        <p>{job.posting.companyName} · {job.posting.postingTitle}</p>
        <p>{job.posting.sourceUrl ?? "주소 없음"}</p>
        <h3>상세 업무</h3>
        <p style={{ whiteSpace: "pre-wrap" }}>{job.posting.jobDescription ?? "확인할 수 없습니다."}</p>
        <h3>자격 요건</h3>
        <p style={{ whiteSpace: "pre-wrap" }}>{job.posting.qualifications ?? "확인할 수 없습니다."}</p>
      </section>

      <section className="status-card" aria-labelledby="job-input-heading">
        <h2 id="job-input-heading">고정된 입력</h2>
        {job.inputs.map(input => <article key={input.extractionId}>
          <h3>{kindLabel(input.kind)}</h3>
          <p>{input.documentTitle} · 버전 {input.versionNo} · {input.file.originalName} · {formatFileSize(input.file.size)}</p>
          <p>읽기 결과 검토 번호 {input.reviewRevision}</p>
          <p><ExtractionLink href={extractionDetailHref(input.extractionId)}>검토한 읽기 결과 보기</ExtractionLink></p>
        </article>)}
      </section>

      <section className="status-card" aria-labelledby="job-question-heading">
        <h2 id="job-question-heading">고정된 문항</h2>
        {[...job.questions].sort((left, right) => left.position - right.position).map(question => <article key={question.questionId}>
          <h3>{question.position}번 문항</h3>
          <p style={{ whiteSpace: "pre-wrap" }}>{question.prompt}</p>
          <p>제한: {question.limitValue === null ? "없음" : `${question.limitValue} · ${limitUnitLabel(question.limitUnit)}`}</p>
          <p>공백: {spacePolicyLabel(question.spacePolicy)}</p>
        </article>)}
      </section>

      {job.candidate && <section className="status-card" aria-labelledby="candidate-heading">
        <h2 id="candidate-heading">수정안 후보</h2>
        <p className="note">이 후보는 아직 초안이 아닙니다. 가져온 뒤에만 기존 중간 저장·확정 흐름을 사용합니다.</p>
        {job.candidate.warnings.length > 0 && <p className="note">추가 확인이 필요한 답변입니다. 원본 자료와 실제 경력을 대조해 주세요.</p>}
        {[...job.questions].sort((left, right) => left.position - right.position).map(question => {
          const answer = job.candidate?.answers.find(item => item.questionId === question.questionId);
          return <article key={question.questionId}>
            <h3>{question.position}번 문항</h3>
            <p style={{ whiteSpace: "pre-wrap" }}>{question.prompt}</p>
            <p style={{ whiteSpace: "pre-wrap" }}>{answer?.text || "답변이 없습니다."}</p>
            {answer && <p className="note">표시된 출처: {answer.usedSourceKinds.map(kind => kind === "RESUME" ? "이력서" : kind === "COVER_LETTER" ? "기본 자기소개서" : kind === "POSTING" ? "채용 공고" : kind === "QUESTION" ? "문항" : "검토 자료").join(", ")}</p>}
          </article>;
        })}
        {job.importedLetterId ? <p>
          <Link href={`/applications/${applicationId}/letters/${job.importedLetterId}`}>가져온 초안 보기</Link>
        </p> : <>
          {importRetry && <p className="note">이전 가져오기 요청이 끝나지 않았습니다. 같은 요청으로 다시 시도해 주세요.</p>}
          {parentStatus === "SUBMITTED" && <p className="note">지원 완료된 지원에서는 이력만 볼 수 있습니다.</p>}
          <p>
            <button type="button" disabled={busy || !signedIn || !canImport} onClick={() => { void importCandidate(); }}>
              {busy ? "가져오는 중" : importRetry ? "같은 요청으로 다시 가져오기" : "이 수정안을 새 초안으로 가져오기"}
            </button>
          </p>
        </>}
      </section>}

      {(createRetry || (canRetryLetterGeneration(job) && parentStatus === "PREPARING")) && <section className="status-card" aria-labelledby="retry-heading">
        <h2 id="retry-heading">새 요청으로 다시 시도</h2>
        <p className="note">이전 결과는 덮지 않습니다. 새 요청 키와 전송 동의가 필요합니다. 아래 현재 전송 대상은 이 작업에 저장된 이름과 다를 수 있습니다.</p>
        {capabilityRefreshRequired && !capability ? <p>
          <button type="button" disabled={capabilityRefreshing} onClick={() => { void refreshCapability(); }}>
            {capabilityRefreshing ? "확인 중" : "현재 전송 대상 다시 확인"}
          </button>
        </p> : consentTarget ? <p>현재 전송 대상: 제공자 {consentTarget.expectedProviderName} · 모델 {consentTarget.expectedModelName}</p>
          : <p className="note">현재 전송 대상의 제공자와 모델을 확인한 뒤에만 동의할 수 있습니다.</p>}
        {requiresReviewedText && <ReviewedTransmissionPanel
          capability={capability}
          text={reviewedText}
          privacyAck={privacyAck}
          disabled={busy || createRetry}
          loading={false}
          loadFailed={false}
          loadMessage=""
          missingStoredText={storedReviewText === null}
          onTextChange={value => { setReviewedText(value); resetFinalConfirmations(); setFailed(false); setMessage(""); }}
          onPrivacyAckChange={value => { setPrivacyAck(value); setFailed(false); setMessage(""); }}
        />}
        <p>
          <label htmlFor="retry-incomplete-ack">
            <input id="retry-incomplete-ack" type="checkbox" checked={incompleteAck} disabled={busy || createRetry || !consentTarget || capabilityRefreshRequired}
              onChange={event => setIncompleteAck(event.target.checked)} />
            {" "}문서 배치·그림 글자가 빠질 수 있음을 확인했습니다.
          </label>
        </p>
        <p>
          <label htmlFor="retry-transmission-ack">
            <input id="retry-transmission-ack" type="checkbox" checked={transmissionAck} disabled={busy || createRetry || !consentTarget || capabilityRefreshRequired}
              onChange={event => setTransmissionAck(event.target.checked)} />
            {" "}{generationTransmissionConsentLabel(capability, true)}
          </label>
        </p>
        {retryRequiresDuplicateCostAck(job) && <p>
          <label htmlFor="retry-cost-ack">
            <input id="retry-cost-ack" type="checkbox" checked={duplicateCostAck} disabled={busy || createRetry || !consentTarget || capabilityRefreshRequired}
              onChange={event => setDuplicateCostAck(event.target.checked)} />
            {" "}{retryDuplicateAckLabel(capability)}
          </label>
        </p>}
        {createRetry && <p className="note">이전 재시도 요청이 끝나지 않았습니다. 같은 요청으로 다시 시도해 주세요.</p>}
        <p>
          <button type="button" disabled={busy || !signedIn || (!createRetry && !reviewedReady) || !canRetryLetterGenerationNow({
            capability, capabilityRefreshRequired, unresolvedCreate: createRetry,
          })}
            onClick={() => { void retryGeneration(); }}>
            {busy ? "요청 중" : createRetry ? "같은 요청으로 다시 만들기" : "새 요청으로 다시 생성"}
          </button>
        </p>
      </section>}
    </>}

    <p><Link href={letterGenerationListHref(applicationId)}>생성 작업 목록</Link></p>
    <p role={failed ? "alert" : "status"} aria-live="polite">{message}</p>
  </>;
}
