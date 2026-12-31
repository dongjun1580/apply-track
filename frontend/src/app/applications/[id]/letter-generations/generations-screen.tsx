"use client";

import Link, { useApplicationHref } from "@/app/applications/application-link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { isApplication, type ApplicationDetail } from "@/lib/application-response";
import { koreanError, problemOf, readCsrf, readJson } from "@/lib/browser-api";
import { formatFileSize, kindLabel } from "@/lib/document-response";
import { extractionDetailHref, extractionListHref } from "@/lib/document-extraction-query";
import { isExtractionPage, type ExtractionView } from "@/lib/document-extraction-response";
import { loginReadiness, type LoginReadiness } from "@/lib/login-readiness";
import {
  buildLetterGenerationCreateRequest, canStartLetterGeneration, currentGenerationConsentTarget,
  generationBlockedReason, generationBudgetExhausted, generationBudgetExhaustedBanner,
  generationInputsFromSelection, isConfirmedLetterGenerationCreateFailure,
  isLetterGenerationPolicyChanged, isLetterGenerationPrivacyReviewRequired,
  nextLetterGenerationCreateAttempt, providerUnavailableBanner,
  reviewedExtractionsForVersion, selectedGenerationSources, shouldApplyLetterGenerationFetch,
  type LetterGenerationCreateAttempt,
} from "@/lib/letter-generation-draft";
import {
  composeReviewedTransmissionDraft, isReviewedTransmissionTextReady, loadAllExtractionPreviewText,
  reviewedTransmissionSeedKey,
} from "@/lib/letter-generation-transmission";
import GenerationPolicyPanel, { generationTransmissionConsentLabel } from "./generation-policy-panel";
import ReviewedTransmissionPanel from "./reviewed-transmission-panel";
import {
  apiLetterGenerationCapabilityPath, apiLetterGenerationCreatePath, apiLetterGenerationListPath,
  letterGenerationJobHref, letterGenerationListHref, LETTER_GENERATION_LIST_DEFAULTS,
} from "@/lib/letter-generation-query";
import {
  generationRequiresReviewedText, isLetterGenerationCapability, isLetterGenerationCreateSuccessStatus,
  isLetterGenerationSummaryPage, isLetterGenerationView, letterGenerationStatusLabel,
  reviewedTransmissionMaxChars, type LetterGenerationCapability, type LetterGenerationSummary,
} from "@/lib/letter-generation-response";
import { isPreparationView, type PreparationView } from "@/lib/preparation-response";
import { isSourceSelectionView, type SourceSelectionView } from "@/lib/source-response";

const PAGE_SIZE = LETTER_GENERATION_LIST_DEFAULTS.size;
const EXTRACTION_PAGE_SIZE = 100;

function mutationMessage(status: number, data: unknown, fallback: string): string {
  const problem = problemOf(data);
  if (status === 401) return "로그인이 필요합니다. 선택한 내용은 유지됩니다.";
  if (status === 404) return "지원 정보 또는 읽기 결과를 찾지 못했습니다. 선택한 내용은 유지됩니다.";
  if (status === 409 && problem?.code === "REVISION_CONFLICT") {
    return "지원 또는 준비 내용이 바뀌어 생성하지 못했습니다. 최신 내용을 다시 확인해 주세요.";
  }
  if (status === 409 && problem?.code === "PREPARATION_CLOSED") {
    return "지원 완료된 지원에서는 새 수정안을 만들 수 없습니다.";
  }
  if (status === 409 && problem?.code === "QUESTIONS_NOT_CONFIRMED") {
    return "문항을 모두 확인한 뒤에만 수정안을 만들 수 있습니다.";
  }
  if (status === 409 && problem?.code === "SOURCE_REQUIRED") {
    return "이력서와 자기소개서 버전을 모두 선택한 뒤에만 수정안을 만들 수 있습니다.";
  }
  if (status === 409 && problem?.code === "SOURCE_TEXT_MISSING") {
    return "검토된 문서 내용이 없어 생성하지 못했습니다.";
  }
  if (status === 409 && problem?.code === "REQUEST_CONFLICT") {
    return "같은 요청으로 다른 내용이 이미 처리되었습니다. 목록을 다시 확인해 주세요.";
  }
  if (status === 409 && problem?.code === "GENERATION_IN_PROGRESS") {
    return "이 지원의 생성 작업이 이미 진행 중입니다.";
  }
  if (status === 409 && problem?.code === "GENERATION_POLICY_CHANGED") {
    return "전송 대상이 바뀌어 생성하지 못했습니다. 현재 제공자와 모델을 다시 확인한 뒤 다시 동의해 주세요.";
  }
  if (status === 429) return "진행 중인 생성 작업이 있어 새 요청을 받지 못했습니다.";
  if (status === 503) return "생성 제공자가 아직 준비되지 않았습니다. 기존 작업은 그대로 볼 수 있습니다.";
  if (isLetterGenerationPrivacyReviewRequired(status, problem?.code)) {
    return "전송 글에 개인정보로 보이는 값이 남아 있을 수 있습니다. 글을 다시 확인하고 가린 뒤 다시 동의해 주세요. 일치한 값은 표시하지 않습니다.";
  }
  if (status === 400 && (problem?.code === "CONSENT_REQUIRED" || problem?.code === "INVALID_LETTER")) {
    return "전송 확인과 요청 내용을 확인해 주세요. 선택한 내용은 유지됩니다.";
  }
  return typeof problem?.detail === "string" ? problem.detail : fallback;
}

async function loadReviewedExtractions(versionId: string, signal: AbortSignal): Promise<ExtractionView[]> {
  const collected: ExtractionView[] = [];
  let page = 0;
  let totalPages = 1;
  while (page < totalPages) {
    const response = await fetch(`/api/document-versions/${versionId}/extractions?page=${page}&size=${EXTRACTION_PAGE_SIZE}`, {
      signal, cache: "no-store",
    });
    if (!response.ok) {
      throw new Error(response.status === 401 ? "로그인 후 읽기 결과를 확인할 수 있습니다."
        : response.status === 404 ? "문서 버전을 찾지 못했습니다."
        : "읽기 결과를 불러오지 못했습니다.");
    }
    const data: unknown = await response.json();
    if (!isExtractionPage(data, versionId) || data.page !== page) {
      throw new Error("읽기 결과 목록을 확인하지 못했습니다.");
    }
    collected.push(...reviewedExtractionsForVersion(data.items, versionId));
    totalPages = data.totalPages;
    page += 1;
    if (page > 50) throw new Error("읽기 결과 목록을 불러오지 못했습니다.");
  }
  return collected;
}

export function InvalidLetterGenerationList({ applicationId }: { applicationId: string }) {
  return <section className="status-card">
    <p role="alert">목록 페이지 주소가 올바르지 않습니다.</p>
    <p><Link href={letterGenerationListHref(applicationId)}>첫 페이지로 이동</Link></p>
  </section>;
}

function ExtractionLink({ href, children }: { href: string; children: string }) {
  return <a href={href} target="_blank" rel="noopener noreferrer">{children} (새 탭)</a>;
}

export default function LetterGenerationsScreen({
  applicationId,
  page,
  loginUrl,
}: {
  applicationId: string;
  page: number;
  loginUrl: string;
}) {
  const router = useRouter();
  const applicationHref = useApplicationHref();
  const [login, setLogin] = useState<LoginReadiness | null>(null);
  const [authFailed, setAuthFailed] = useState(false);
  const [authReload, setAuthReload] = useState(0);
  const [application, setApplication] = useState<ApplicationDetail | null>(null);
  const [preparation, setPreparation] = useState<PreparationView | null>(null);
  const [sources, setSources] = useState<SourceSelectionView | null>(null);
  const [capability, setCapability] = useState<LetterGenerationCapability | null>(null);
  const [resumeExtractions, setResumeExtractions] = useState<ExtractionView[]>([]);
  const [coverLetterExtractions, setCoverLetterExtractions] = useState<ExtractionView[]>([]);
  const [resumeExtractionId, setResumeExtractionId] = useState("");
  const [coverLetterExtractionId, setCoverLetterExtractionId] = useState("");
  const [items, setItems] = useState<LetterGenerationSummary[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [incompleteAck, setIncompleteAck] = useState(false);
  const [transmissionAck, setTransmissionAck] = useState(false);
  const [privacyAck, setPrivacyAck] = useState(false);
  const [reviewedText, setReviewedText] = useState("");
  const [reviewedLoading, setReviewedLoading] = useState(false);
  const [reviewedFailed, setReviewedFailed] = useState(false);
  const [reviewedMessage, setReviewedMessage] = useState("");
  const [reviewedReload, setReviewedReload] = useState(0);
  const [loadMessage, setLoadMessage] = useState("불러오는 중입니다.");
  const [loadFailed, setLoadFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [createRetry, setCreateRetry] = useState(false);
  const [capabilityRefreshRequired, setCapabilityRefreshRequired] = useState(false);
  const [capabilityRefreshing, setCapabilityRefreshing] = useState(false);
  const createAttempt = useRef<LetterGenerationCreateAttempt | null>(null);
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const loadGeneration = useRef(0);
  const capabilityGeneration = useRef(0);
  const capabilityController = useRef<AbortController | null>(null);
  const reviewedGeneration = useRef(0);
  const reviewedController = useRef<AbortController | null>(null);
  const lastReviewedSeedKey = useRef<string | null>(null);
  const loadedApplicationId = useRef(applicationId);

  const signedIn = login?.kind === "signed-in";
  const selected = selectedGenerationSources(sources);
  const resumeExtraction = resumeExtractions.find(item => item.id === resumeExtractionId) ?? null;
  const coverLetterExtraction = coverLetterExtractions.find(item => item.id === coverLetterExtractionId) ?? null;
  const blocked = generationBlockedReason({
    application, preparation, sources, capability, resumeExtraction, coverLetterExtraction,
  });
  const canSubmit = canStartLetterGeneration({
    application, preparation, sources, capability, resumeExtraction, coverLetterExtraction,
    unresolvedCreate: createRetry,
  });
  const consentTarget = currentGenerationConsentTarget(capability);
  const requiresReviewedText = generationRequiresReviewedText(capability);
  const reviewedReady = !requiresReviewedText || (
    !reviewedLoading && !reviewedFailed
    && isReviewedTransmissionTextReady(reviewedText, reviewedTransmissionMaxChars(capability))
    && privacyAck
  );
  const formReady = Boolean(application && preparation && sources && (capability || capabilityRefreshRequired));

  function resetFinalConfirmations() {
    setIncompleteAck(false);
    setTransmissionAck(false);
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
    if (loadedApplicationId.current !== applicationId) {
      loadedApplicationId.current = applicationId;
      createAttempt.current = null;
      setCreateRetry(false);
      setResumeExtractionId("");
      setCoverLetterExtractionId("");
      setIncompleteAck(false);
      setTransmissionAck(false);
      setPrivacyAck(false);
      setReviewedText("");
      lastReviewedSeedKey.current = null;
      setCapabilityRefreshRequired(false);
    }
    const capabilityEpoch = ++capabilityGeneration.current;
    capabilityController.current?.abort();
    setCapabilityRefreshing(false);
    setApplication(null); setPreparation(null); setSources(null); setCapability(null);
    setResumeExtractions([]); setCoverLetterExtractions([]); setItems([]);
    setLoadFailed(false); setTotalPages(0); setLoadMessage("불러오는 중입니다.");
    async function load() {
      try {
        const [applicationResponse, preparationResponse, sourcesResponse, capabilityResponse, jobsResponse] = await Promise.all([
          fetch(`/api/applications/${applicationId}`, { signal: abort.signal, cache: "no-store" }),
          fetch(`/api/applications/${applicationId}/preparation`, { signal: abort.signal, cache: "no-store" }),
          fetch(`/api/applications/${applicationId}/preparation/sources`, { signal: abort.signal, cache: "no-store" }),
          fetch(apiLetterGenerationCapabilityPath(applicationId), { signal: abort.signal, cache: "no-store" }),
          fetch(apiLetterGenerationListPath(applicationId, { page, size: PAGE_SIZE }), { signal: abort.signal, cache: "no-store" }),
        ]);
        if (!applicationResponse.ok) {
          throw new Error(applicationResponse.status === 401 ? "로그인 후 지원 정보를 확인할 수 있습니다."
            : applicationResponse.status === 404 ? "지원 정보를 찾지 못했습니다."
            : "지원 정보를 불러오지 못했습니다.");
        }
        if (!preparationResponse.ok) {
          throw new Error(preparationResponse.status === 401 ? "로그인 후 준비 내용을 확인할 수 있습니다."
            : preparationResponse.status === 404 ? "지원 정보를 찾지 못했습니다."
            : "준비 내용을 불러오지 못했습니다.");
        }
        if (!sourcesResponse.ok) {
          throw new Error(sourcesResponse.status === 401 ? "로그인 후 기본 문서 선택을 확인할 수 있습니다."
            : sourcesResponse.status === 404 ? "지원 정보를 찾지 못했습니다."
            : "기본 문서 선택을 불러오지 못했습니다.");
        }
        if (!capabilityResponse.ok) {
          throw new Error(capabilityResponse.status === 401 ? "로그인 후 생성 가능 여부를 확인할 수 있습니다."
            : capabilityResponse.status === 404 ? "지원 정보를 찾지 못했습니다."
            : "생성 가능 여부를 불러오지 못했습니다.");
        }
        if (!jobsResponse.ok) {
          throw new Error(jobsResponse.status === 401 ? "로그인 후 생성 작업을 확인할 수 있습니다."
            : jobsResponse.status === 404 ? "지원 정보를 찾지 못했습니다."
            : "생성 작업 목록을 불러오지 못했습니다.");
        }
        const applicationData: unknown = await applicationResponse.json();
        const preparationData: unknown = await preparationResponse.json();
        const sourcesData: unknown = await sourcesResponse.json();
        const capabilityData: unknown = await capabilityResponse.json();
        const jobsData: unknown = await jobsResponse.json();
        if (!shouldApplyLetterGenerationFetch({
          generation: current, currentGeneration: loadGeneration.current, aborted: abort.signal.aborted,
        })) return;
        if (!isApplication(applicationData) || applicationData.id !== applicationId) {
          throw new Error("지원 응답을 확인하지 못했습니다.");
        }
        if (!isPreparationView(preparationData, applicationId)) throw new Error("준비 응답을 확인하지 못했습니다.");
        if (!isSourceSelectionView(sourcesData, applicationId)) throw new Error("기본 문서 선택 응답을 확인하지 못했습니다.");
        if (!isLetterGenerationCapability(capabilityData)) throw new Error("생성 가능 여부 응답을 확인하지 못했습니다.");
        if (!isLetterGenerationSummaryPage(jobsData, applicationId, { page, size: PAGE_SIZE })) {
          throw new Error("생성 작업 목록 응답을 확인하지 못했습니다.");
        }
        const chosen = selectedGenerationSources(sourcesData);
        const [resumeItems, coverItems] = chosen
          ? await Promise.all([
            loadReviewedExtractions(chosen.resume.documentVersionId, abort.signal),
            loadReviewedExtractions(chosen.coverLetter.documentVersionId, abort.signal),
          ])
          : [[], []];
        if (!shouldApplyLetterGenerationFetch({
          generation: current, currentGeneration: loadGeneration.current, aborted: abort.signal.aborted,
        })) return;
        setApplication(applicationData);
        setPreparation(preparationData);
        setSources(sourcesData);
        if (capabilityEpoch === capabilityGeneration.current) {
          setCapability(capabilityData);
          setCapabilityRefreshRequired(false);
          if (!createAttempt.current) {
            resetFinalConfirmations();
          }
        }
        setResumeExtractions(resumeItems);
        setCoverLetterExtractions(coverItems);
        if (!createAttempt.current) {
          setResumeExtractionId(currentId => resumeItems.some(item => item.id === currentId) ? currentId : (resumeItems[0]?.id ?? ""));
          setCoverLetterExtractionId(currentId => coverItems.some(item => item.id === currentId) ? currentId : (coverItems[0]?.id ?? ""));
        }
        setItems(jobsData.items);
        setTotalPages(jobsData.totalPages);
        setLoadMessage(jobsData.items.length ? "" : "저장한 생성 작업이 없습니다.");
      } catch (error) {
        if (!abort.signal.aborted && current === loadGeneration.current) {
          setLoadFailed(true);
          setLoadMessage(koreanError(error, "생성 화면을 불러오지 못했습니다."));
        }
      }
    }
    void load();
    return () => abort.abort();
  }, [applicationId, page, reload]);

  useEffect(() => {
    if (createRetry || !requiresReviewedText) {
      setReviewedLoading(false);
      if (!requiresReviewedText) {
        setReviewedFailed(false);
        setReviewedMessage("");
      }
      return;
    }
    if (!application || !preparation) {
      setReviewedLoading(false);
      return;
    }
    if (!resumeExtraction || !coverLetterExtraction) {
      lastReviewedSeedKey.current = null;
      setReviewedText("");
      setReviewedLoading(false);
      setReviewedFailed(false);
      setReviewedMessage(selected ? "검토된 읽기 결과를 고르면 전송 글을 구성합니다." : "");
      return;
    }
    const resume = resumeExtraction;
    const cover = coverLetterExtraction;
    const currentApplication = application;
    const currentPreparation = preparation;
    const seedKey = reviewedTransmissionSeedKey({
      applicationId,
      resume: {
        id: resume.id,
        documentVersionId: resume.documentVersionId,
        revision: resume.revision,
      },
      coverLetter: {
        id: cover.id,
        documentVersionId: cover.documentVersionId,
        revision: cover.revision,
      },
      posting: {
        companyName: currentApplication.companyName,
        postingTitle: currentApplication.postingTitle,
        jobDescription: currentApplication.jobDescription,
        qualifications: currentApplication.qualifications,
      },
      questions: currentPreparation.questions.map(question => ({
        id: question.id,
        position: question.position,
        prompt: question.prompt,
        limitValue: question.limitValue,
        limitUnit: question.limitUnit,
        spacePolicy: question.spacePolicy,
      })),
    });
    if (seedKey === lastReviewedSeedKey.current) {
      setReviewedLoading(false);
      return;
    }
    const abort = new AbortController();
    const current = ++reviewedGeneration.current;
    reviewedController.current?.abort();
    reviewedController.current = abort;
    setReviewedLoading(true);
    setReviewedFailed(false);
    setReviewedMessage("전송 글을 구성하는 중입니다.");
    async function loadReviewedSources() {
      try {
        const [resumeText, coverLetterText] = await Promise.all([
          loadAllExtractionPreviewText({
            extractionId: resume.id,
            documentVersionId: resume.documentVersionId,
            charCount: resume.charCount,
            signal: abort.signal,
          }),
          loadAllExtractionPreviewText({
            extractionId: cover.id,
            documentVersionId: cover.documentVersionId,
            charCount: cover.charCount,
            signal: abort.signal,
          }),
        ]);
        if (!shouldApplyLetterGenerationFetch({
          generation: current, currentGeneration: reviewedGeneration.current, aborted: abort.signal.aborted,
        })) return;
        setReviewedText(composeReviewedTransmissionDraft({
          resumeText,
          coverLetterText,
          companyName: currentApplication.companyName,
          postingTitle: currentApplication.postingTitle,
          jobDescription: currentApplication.jobDescription,
          qualifications: currentApplication.qualifications,
          questions: currentPreparation.questions.map(question => ({
            position: question.position,
            prompt: question.prompt,
            limitValue: question.limitValue,
            limitUnit: question.limitUnit,
            spacePolicy: question.spacePolicy,
          })),
        }));
        lastReviewedSeedKey.current = seedKey;
        resetFinalConfirmations();
        setReviewedLoading(false);
        setReviewedMessage("전송 글을 확인한 뒤 필요한 내용을 고쳐 주세요.");
      } catch (error) {
        if (!shouldApplyLetterGenerationFetch({
          generation: current, currentGeneration: reviewedGeneration.current, aborted: abort.signal.aborted,
        })) return;
        lastReviewedSeedKey.current = null;
        setReviewedText("");
        setReviewedLoading(false);
        setReviewedFailed(true);
        setReviewedMessage(koreanError(error, "전송 글을 구성하지 못했습니다. 선택한 내용은 유지됩니다."));
        resetFinalConfirmations();
      }
    }
    void loadReviewedSources();
    return () => abort.abort();
  }, [
    applicationId, application, preparation, resumeExtraction, coverLetterExtraction, requiresReviewedText,
    createRetry, reviewedReload,
  ]);

  useEffect(() => () => {
    generation.current += 1;
    loadGeneration.current += 1;
    capabilityGeneration.current += 1;
    reviewedGeneration.current += 1;
    controller.current?.abort();
    capabilityController.current?.abort();
    reviewedController.current?.abort();
  }, [applicationId]);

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
      setMessage(koreanError(error, "현재 전송 대상을 다시 확인하지 못했습니다. 선택한 내용은 유지됩니다."));
    } finally {
      if (current === capabilityGeneration.current) setCapabilityRefreshing(false);
    }
  }

  async function createGeneration() {
    if (busy) return;
    if (!signedIn) {
      setFailed(true); setMessage("로그인 상태를 확인한 뒤 수정안을 만들어 주세요.");
      return;
    }
    if (!createAttempt.current) {
      if (!application || !preparation || !capability?.available || !capability.policyVersion
        || !resumeExtraction || !coverLetterExtraction || capabilityRefreshRequired
        || generationBudgetExhausted(capability)) {
        setFailed(true); setMessage(blocked ?? "수정안을 만들 수 없습니다.");
        return;
      }
      if (!incompleteAck || !transmissionAck) {
        setFailed(true); setMessage("내용 완전성 확인과 외부 전송 동의를 각각 체크해 주세요.");
        return;
      }
      if (requiresReviewedText && !reviewedReady) {
        setFailed(true); setMessage("전송 글을 확인하고 개인정보 제거를 체크한 뒤에만 요청할 수 있습니다.");
        return;
      }
      const inputs = generationInputsFromSelection(resumeExtraction, coverLetterExtraction);
      const payload = inputs ? buildLetterGenerationCreateRequest({
        requestId: crypto.randomUUID(),
        applicationRevision: application.revision,
        preparationRevision: preparation.revision,
        inputs,
        capability,
        retryOf: null,
        possibleDuplicateCostAcknowledged: false,
        reviewedTransmissionText: requiresReviewedText ? reviewedText : undefined,
        privacyConfirmed: requiresReviewedText ? privacyAck : undefined,
      }) : null;
      createAttempt.current = nextLetterGenerationCreateAttempt(null, payload);
    } else if (resumeExtraction && coverLetterExtraction) {
      const frozen = JSON.parse(createAttempt.current.body) as { inputs?: { extractionId: string }[] };
      const frozenIds = new Set((frozen.inputs ?? []).map(item => item.extractionId));
      if (!frozenIds.has(resumeExtraction.id) || !frozenIds.has(coverLetterExtraction.id)) {
        setFailed(true); setMessage("이전 생성 요청이 끝나기 전에는 입력을 바꿀 수 없습니다. 같은 요청으로 다시 시도해 주세요.");
        return;
      }
    }
    if (!createAttempt.current) {
      setFailed(true); setMessage("생성 요청을 준비하지 못했습니다. 선택한 내용은 유지됩니다.");
      return;
    }
    setCreateRetry(true);
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("수정안 생성 작업을 요청하는 중입니다.");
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
      if (!response.ok) throw new Error(mutationMessage(response.status, data, "수정안 생성 작업을 만들지 못했습니다."));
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
        : login.googleConfigured ? "수정안을 만들려면 먼저 로그인해 주세요."
        : "Google 로그인이 아직 준비 중입니다. 준비 후 수정안을 만들 수 있습니다."}</p>
      {authFailed && <button type="button" onClick={() => setAuthReload(value => value + 1)}>로그인 상태 다시 확인</button>}
      {login?.kind === "signed-out" && login.googleConfigured && <p><a href={loginUrl}>Google 계정으로 로그인</a></p>}
    </section>

    <p className="note">생성 결과는 바로 초안이 되지 않습니다. 검토한 뒤 가져올 때만 새 AI 초안이 만들어지며, 기존 수동 초안·확정본·제출본은 바뀌지 않습니다.</p>
    {providerUnavailableBanner(capability) && <p role="alert">{providerUnavailableBanner(capability)}</p>}
    {generationBudgetExhaustedBanner(capability) && <p role="alert">{generationBudgetExhaustedBanner(capability)}</p>}
    <p role={loadFailed ? "alert" : "status"}>{loadMessage}</p>
    {loadFailed && <button type="button" onClick={() => setReload(value => value + 1)}>생성 화면 다시 불러오기</button>}

    {formReady && application && preparation && sources && <>
      <p>{application.submissionStatus === "PREPARING" ? "준비 중" : "지원 완료"} · 지원 저장 번호 {application.revision} · 준비 저장 번호 {preparation.revision}</p>
      <section className="status-card" aria-labelledby="capability-heading">
        <h2 id="capability-heading">생성 가능 여부</h2>
        {capabilityRefreshRequired && !capability ? <>
          <p role="alert">전송 대상이 바뀌었습니다. 현재 제공자와 모델을 다시 확인하기 전에는 새 요청을 보낼 수 없습니다.</p>
          <p>
            <button type="button" disabled={capabilityRefreshing} onClick={() => { void refreshCapability(); }}>
              {capabilityRefreshing ? "확인 중" : "현재 전송 대상 다시 확인"}
            </button>
          </p>
        </> : capability?.available ? <>
          <p>제공자 {capability.providerName} · 모델 {capability.modelName}</p>
          <p>정책 버전 {capability.policyVersion}</p>
        </> : <p className="note">{providerUnavailableBanner(capability)}</p>}
      </section>

      <GenerationPolicyPanel capability={capability} />

      <section className="status-card" aria-labelledby="posting-heading">
        <h2 id="posting-heading">전송할 공고</h2>
        <p>{application.companyName} · {application.postingTitle}</p>
        <p>{application.sourceUrl ?? "주소 없음"}</p>
        <p className="note">파일 원본·캡처 이미지·다른 지원 내용은 보내지 않습니다. 주소는 저장된 문자열이며 서버나 모델이 열지 않습니다.</p>
      </section>

      <section className="status-card" aria-labelledby="source-heading">
        <h2 id="source-heading">선택한 문서와 검토된 읽기 결과</h2>
        {!selected && <p>이력서와 자기소개서 버전을 모두 선택해야 합니다. <Link href={`/applications/${applicationId}/preparation/sources`}>기본 문서 선택</Link></p>}
        {selected && <>
          <article>
            <h3>{kindLabel("RESUME")}</h3>
            <p>{selected.resume.documentTitle} · 버전 {selected.resume.versionNo}</p>
            <p>{selected.resume.file.originalName} · {formatFileSize(selected.resume.file.size)}</p>
            <p><ExtractionLink href={extractionListHref(selected.resume.documentVersionId)}>이 버전 내용 읽기</ExtractionLink></p>
            {resumeExtractions.length === 0 ? <p className="note">이 버전의 검토된 읽기 결과가 없습니다. 읽기 화면에서 검토를 완료해 주세요.</p>
              : <p>
                <label htmlFor="extraction-RESUME">검토된 읽기 결과</label>
                <select id="extraction-RESUME" value={resumeExtractionId} disabled={busy || createRetry}
                  onChange={event => { setResumeExtractionId(event.target.value); resetFinalConfirmations(); }}>
                  {resumeExtractions.map(item => <option key={item.id} value={item.id}>
                    검토 번호 {item.revision} · {item.charCount ?? 0}자 · {item.file.originalName}
                  </option>)}
                </select>
                {resumeExtractionId && <> · <ExtractionLink href={extractionDetailHref(resumeExtractionId)}>선택한 결과 보기</ExtractionLink></>}
              </p>}
          </article>
          <article>
            <h3>{kindLabel("COVER_LETTER")}</h3>
            <p>{selected.coverLetter.documentTitle} · 버전 {selected.coverLetter.versionNo}</p>
            <p>{selected.coverLetter.file.originalName} · {formatFileSize(selected.coverLetter.file.size)}</p>
            <p><ExtractionLink href={extractionListHref(selected.coverLetter.documentVersionId)}>이 버전 내용 읽기</ExtractionLink></p>
            {coverLetterExtractions.length === 0 ? <p className="note">이 버전의 검토된 읽기 결과가 없습니다. 읽기 화면에서 검토를 완료해 주세요.</p>
              : <p>
                <label htmlFor="extraction-COVER_LETTER">검토된 읽기 결과</label>
                <select id="extraction-COVER_LETTER" value={coverLetterExtractionId} disabled={busy || createRetry}
                  onChange={event => { setCoverLetterExtractionId(event.target.value); resetFinalConfirmations(); }}>
                  {coverLetterExtractions.map(item => <option key={item.id} value={item.id}>
                    검토 번호 {item.revision} · {item.charCount ?? 0}자 · {item.file.originalName}
                  </option>)}
                </select>
                {coverLetterExtractionId && <> · <ExtractionLink href={extractionDetailHref(coverLetterExtractionId)}>선택한 결과 보기</ExtractionLink></>}
              </p>}
          </article>
        </>}
      </section>

      <section className="status-card" aria-labelledby="question-heading">
        <h2 id="question-heading">확인한 문항</h2>
        {preparation.questions.length === 0 && <p>저장된 문항이 없습니다.</p>}
        {preparation.questions.map(question => <p key={question.id}>
          {question.position}. {question.prompt} · {question.confirmed ? "확인됨" : "미확인"}
        </p>)}
      </section>

      {requiresReviewedText && <ReviewedTransmissionPanel
        capability={capability}
        text={reviewedText}
        privacyAck={privacyAck}
        disabled={busy || createRetry}
        loading={reviewedLoading}
        loadFailed={reviewedFailed}
        loadMessage={reviewedMessage}
        missingStoredText={false}
        onTextChange={value => { setReviewedText(value); resetFinalConfirmations(); setFailed(false); setMessage(""); }}
        onPrivacyAckChange={value => { setPrivacyAck(value); setFailed(false); setMessage(""); }}
        onReload={() => {
          lastReviewedSeedKey.current = null;
          setReviewedReload(value => value + 1);
        }}
      />}

      <section className="status-card" aria-labelledby="consent-heading">
        <h2 id="consent-heading">전송 전 확인</h2>
        <p className="note">읽기 성공은 내용이 완전하다는 뜻이 아닙니다. 아래 두 확인은 서로 별개입니다.</p>
        {consentTarget ? <p>현재 전송 대상: 제공자 {consentTarget.expectedProviderName} · 모델 {consentTarget.expectedModelName}</p>
          : <p className="note">현재 전송 대상의 제공자와 모델을 확인한 뒤에만 동의할 수 있습니다.</p>}
        <p>
          <label htmlFor="incomplete-source-ack">
            <input id="incomplete-source-ack" type="checkbox" checked={incompleteAck} disabled={busy || createRetry || !consentTarget || capabilityRefreshRequired}
              onChange={event => { setIncompleteAck(event.target.checked); setFailed(false); setMessage(""); }} />
            {" "}문서 배치·그림 글자가 빠질 수 있음을 확인했습니다.
          </label>
        </p>
        <p>
          <label htmlFor="external-transmission-ack">
            <input id="external-transmission-ack" type="checkbox" checked={transmissionAck} disabled={busy || createRetry || !consentTarget || capabilityRefreshRequired}
              onChange={event => { setTransmissionAck(event.target.checked); setFailed(false); setMessage(""); }} />
            {" "}{generationTransmissionConsentLabel(capability, false)}
          </label>
        </p>
        {blocked && !createRetry && <p className="note">{blocked}</p>}
        {createRetry && <p className="note">이전 생성 요청이 끝나지 않았습니다. 같은 요청으로 다시 시도해 주세요.</p>}
        <p>
          <button type="button" disabled={busy || !signedIn || !canSubmit || (!createRetry && (!incompleteAck || !transmissionAck || !reviewedReady || !capability?.available || capabilityRefreshRequired || generationBudgetExhausted(capability)))}
            onClick={() => { void createGeneration(); }}>
            {busy ? "요청 중" : createRetry ? "같은 요청으로 다시 만들기" : "수정안 생성 요청"}
          </button>
        </p>
      </section>
    </>}

    {items.map(item => <article key={item.id} className="status-card">
      <h2><Link href={letterGenerationJobHref(applicationId, item.id)}>{letterGenerationStatusLabel(item.status)}</Link></h2>
      <p>제공자 {item.providerName} · 모델 {item.modelName}</p>
      {item.importedLetterId && <p className="note">가져온 초안이 있습니다.</p>}
      <p className="note">만든 시각 {item.createdAt}</p>
    </article>)}
    <nav aria-label="생성 작업 페이지">
      <button type="button" disabled={page === 0} onClick={() => router.push(applicationHref(letterGenerationListHref(applicationId, page - 1)))}>이전</button>
      <span> {page + 1} 페이지 </span>
      <button type="button" disabled={page + 1 >= totalPages} onClick={() => router.push(applicationHref(letterGenerationListHref(applicationId, page + 1)))}>다음</button>
    </nav>
    <p role={failed ? "alert" : "status"} aria-live="polite">{message}</p>
  </>;
}
