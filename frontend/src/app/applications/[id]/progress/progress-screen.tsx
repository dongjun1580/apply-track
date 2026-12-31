"use client";

import GmailInboxPanel from "@/app/gmail/gmail-inbox-panel";
import MailDemo from "./mail-demo";
import MailPreview from "./mail-preview";
import Link from "@/app/applications/application-link";
import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { koreanError, problemOf, readCsrf, readJson } from "@/lib/browser-api";
import { loginReadiness, type LoginReadiness } from "@/lib/login-readiness";
import {
  applyLoadedProgress, applyLoadedStages, confirmDiscardUnsavedProgress,
  createReplayNotice, draftFromStage, EMPTY_STAGE_CREATE_DRAFT, hasUnsavedProgressInput,
  isConfirmedStageCreateFailure, isCreateDraftDirty, isExplicitOverallReopen, isOverallDraftDirty,
  isStageDraftDirty, mergeLoadedStagesPreservingDrafts, nextStageCreateAttempt,
  progressWritesAllowed, retryProgressEditBody, retryStageEditBody, shouldApplyProgressFetch,
  shouldClearProgressOnLoad, stageCreateStateAfterProgressLoad, type StageCreateAttempt,
} from "@/lib/application-progress-draft";
import {
  progressHref, withStagePage, type StageListQuery,
} from "@/lib/application-progress-query";
import {
  progressEditPayload, stageCreatePayload, stageEditPayload, stageEditResponseMatches,
  progressEditResponseMatches, type StageCreateDraft, type StageEditDraft,
} from "@/lib/application-progress-request";
import {
  isCreatedStageReplay, isProgressView, isStagePage, isActiveStageView,
  MAX_STAGE_TITLE, isOverallStatus, STAGE_KINDS, STAGE_RESULTS, OVERALL_STATUSES,
  type OverallStatus, type ProgressView, type StageKind, type StageResult, type StageView,
} from "@/lib/application-progress-response";

const KIND_LABELS: Record<StageKind, string> = {
  RECEIPT: "접수",
  DOCUMENT: "서류",
  TEST: "시험",
  INTERVIEW: "면접",
  OTHER: "기타",
};

const RESULT_LABELS: Record<StageResult, string> = {
  UNKNOWN: "미확인",
  PASSED: "합격",
  FAILED: "불합격",
};

const OVERALL_LABELS: Record<OverallStatus, string> = {
  IN_PROGRESS: "진행 중",
  FINAL_PASSED: "최종 합격",
  FINAL_FAILED: "최종 불합격",
  WITHDRAWN: "지원 철회",
};

function mutationMessage(status: number, data: unknown, fallback: string): string {
  const problem = problemOf(data);
  if (status === 401) return "로그인이 필요합니다. 작성 중인 내용은 유지됩니다.";
  if (status === 404) return "지원 또는 전형을 찾지 못했습니다. 작성 중인 내용은 유지됩니다.";
  if (status === 409 && problem?.code === "REVISION_CONFLICT") {
    return "다른 변경이 있어 저장하지 못했습니다. 작성 중인 내용과 기준 버전은 유지됩니다. 최신 내용을 다시 확인해 주세요.";
  }
  if (status === 409 && problem?.code === "REQUEST_CONFLICT") {
    return "같은 요청으로 다른 내용이 이미 처리되었습니다. 작성 중인 내용은 유지됩니다.";
  }
  if (status === 409 && problem?.code === "APPLICATION_NOT_SUBMITTED") {
    return "지원 완료를 기록한 뒤에만 전형과 결과를 저장할 수 있습니다. 작성 중인 내용은 유지됩니다.";
  }
  if (status === 400 && (problem?.code === "INVALID_PROGRESS" || problem?.code === "INVALID_STAGE")) {
    return "입력한 전형·결과 내용을 확인해 주세요. 작성 중인 내용은 유지됩니다.";
  }
  return typeof problem?.detail === "string" ? problem.detail : fallback;
}

function anyStageDirty(drafts: Record<string, StageEditDraft>, items: StageView[]): boolean {
  return items.some(item => {
    const draft = drafts[item.id];
    return draft ? isStageDraftDirty(draft, item) : false;
  });
}

export default function ProgressScreen({
  applicationId,
  query,
  loginUrl,
}: {
  applicationId: string;
  query: StageListQuery;
  loginUrl: string;
}) {
  const [login, setLogin] = useState<LoginReadiness | null>(null);
  const [authFailed, setAuthFailed] = useState(false);
  const [authReload, setAuthReload] = useState(0);
  const [progress, setProgress] = useState<ProgressView | null>(null);
  const [overallStatus, setOverallStatus] = useState<OverallStatus>("IN_PROGRESS");
  const [overallRevision, setOverallRevision] = useState(0);
  const [items, setItems] = useState<StageView[]>([]);
  const [totalPages, setTotalPages] = useState(0);
  const [stageDrafts, setStageDrafts] = useState<Record<string, StageEditDraft>>({});
  const [stageRevisions, setStageRevisions] = useState<Record<string, number>>({});
  const [createDraft, setCreateDraft] = useState<StageCreateDraft>(EMPTY_STAGE_CREATE_DRAFT);
  const [loadMessage, setLoadMessage] = useState("불러오는 중입니다.");
  const [loadFailed, setLoadFailed] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [reload, setReload] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [conflict, setConflict] = useState(false);
  const [reloading, setReloading] = useState(false);
  const [createRetry, setCreateRetry] = useState(false);
  const createAttempt = useRef<StageCreateAttempt | null>(null);
  const overallAttempt = useRef<string | null>(null);
  const stageAttempts = useRef<Record<string, string | null>>({});
  const generation = useRef(0);
  const controller = useRef<AbortController | null>(null);
  const loadGeneration = useRef(0);
  const dirtyRef = useRef(false);
  const progressRef = useRef<ProgressView | null>(null);
  const loadedKey = useRef<string | null>(null);
  const loadedApplicationId = useRef<string | null>(null);
  const explicitReload = useRef(false);
  const mutationRefresh = useRef(false);
  const itemsRef = useRef<StageView[]>([]);
  const stageDraftsRef = useRef<Record<string, StageEditDraft>>({});
  const stageRevisionsRef = useRef<Record<string, number>>({});
  const overallStatusRef = useRef<OverallStatus>("IN_PROGRESS");
  const overallRevisionRef = useRef(0);
  const createDraftRef = useRef<StageCreateDraft>(EMPTY_STAGE_CREATE_DRAFT);
  const createRetryRef = useRef(false);
  const queryKey = `${applicationId}|${query.page}|${query.size}`;

  const signedIn = login?.kind === "signed-in";
  const writable = progress?.applicationId === applicationId && progressWritesAllowed(progress.submissionStatus);
  const overallDirty = progress ? isOverallDraftDirty(overallStatus, progress) : false;
  const createDirty = isCreateDraftDirty(createDraft);
  const stageDirty = anyStageDirty(stageDrafts, items);
  const dirty = hasUnsavedProgressInput({ overallDirty, createDirty, stageDirty });
  dirtyRef.current = dirty;
  progressRef.current = progress;
  itemsRef.current = items;
  stageDraftsRef.current = stageDrafts;
  stageRevisionsRef.current = stageRevisions;
  overallStatusRef.current = overallStatus;
  overallRevisionRef.current = overallRevision;
  createDraftRef.current = createDraft;
  createRetryRef.current = createRetry;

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
    const identityChanged = loadedKey.current !== null && loadedKey.current !== queryKey;
    const firstLoad = loadedKey.current === null;
    const applicationChanged = loadedApplicationId.current !== null
      && loadedApplicationId.current !== applicationId;
    loadedKey.current = queryKey;
    loadedApplicationId.current = applicationId;
    if (identityChanged) {
      dirtyRef.current = false;
      overallAttempt.current = null;
      stageAttempts.current = {};
      explicitReload.current = false;
      mutationRefresh.current = false;
      generation.current += 1;
      controller.current?.abort();
      setBusy(false);
      setFailed(false);
      setMessage("");
      setConflict(false);
      if (applicationChanged || !createAttempt.current) {
        createAttempt.current = null;
        setCreateRetry(false);
        setCreateDraft(EMPTY_STAGE_CREATE_DRAFT);
      }
    }
    const clearView = shouldClearProgressOnLoad(progressRef.current !== null, identityChanged || firstLoad);
    if (clearView) {
      setProgress(null); setItems([]); setTotalPages(0); setStageDrafts({}); setStageRevisions({});
      setOverallStatus("IN_PROGRESS"); setOverallRevision(0); setLoadFailed(false); setNotFound(false);
      setLoadMessage("불러오는 중입니다."); setConflict(false); setMessage("");
    } else {
      setLoadFailed(false); setNotFound(false);
      setLoadMessage("최신 전형·결과를 불러오는 중입니다. 작성 중인 내용은 유지됩니다.");
    }
    setReloading(true);
    async function load() {
      try {
        const [progressResponse, stagesResponse] = await Promise.all([
          fetch(`/api/applications/${applicationId}/progress`, { signal: abort.signal, cache: "no-store" }),
          fetch(`/api/applications/${applicationId}/stages?page=${query.page}&size=${query.size}`, {
            signal: abort.signal, cache: "no-store",
          }),
        ]);
        if (!progressResponse.ok) {
          if (progressResponse.status === 404) {
            if (!abort.signal.aborted && current === loadGeneration.current) {
              explicitReload.current = false;
              mutationRefresh.current = false;
              setNotFound(true);
              setLoadFailed(true);
              setLoadMessage(clearView
                ? "지원 정보를 찾지 못했습니다."
                : "지원 정보를 찾지 못했습니다. 작성 중인 내용은 유지됩니다.");
            }
            return;
          }
          throw new Error(progressResponse.status === 401
            ? "로그인 후 전형·결과를 확인할 수 있습니다."
            : "전형·결과를 불러오지 못했습니다.");
        }
        if (!stagesResponse.ok) {
          throw new Error(stagesResponse.status === 401
            ? "로그인 후 전형·결과를 확인할 수 있습니다."
            : stagesResponse.status === 404
              ? "지원 정보를 찾지 못했습니다."
              : "전형 목록을 불러오지 못했습니다.");
        }
        const progressData: unknown = await progressResponse.json();
        const stagesData: unknown = await stagesResponse.json();
        if (!shouldApplyProgressFetch({
          dirty: dirtyRef.current,
          explicitReload: explicitReload.current || clearView,
          mutationRefresh: mutationRefresh.current,
          generation: current,
          currentGeneration: loadGeneration.current,
          aborted: abort.signal.aborted,
        })) {
          if (!abort.signal.aborted && current === loadGeneration.current) {
            setLoadMessage("");
          }
          return;
        }
        if (!isProgressView(progressData, applicationId)) {
          throw new Error("전체 결과 응답을 확인하지 못했습니다.");
        }
        if (!isStagePage(stagesData, applicationId) || stagesData.page !== query.page || stagesData.size !== query.size) {
          throw new Error("전형 목록 응답을 확인하지 못했습니다.");
        }
        const loadedProgress = applyLoadedProgress(progressData);
        const preserveDrafts = mutationRefresh.current && dirtyRef.current && !explicitReload.current;
        const loadedStages = preserveDrafts
          ? mergeLoadedStagesPreservingDrafts(
            stagesData.items, stageDraftsRef.current, stageRevisionsRef.current, itemsRef.current,
          )
          : applyLoadedStages(stagesData.items);
        const keepOverall = preserveDrafts && progressRef.current
          && isOverallDraftDirty(overallStatusRef.current, progressRef.current);
        const nextCreate = stageCreateStateAfterProgressLoad({
          applicationChanged,
          preserveOtherDrafts: preserveDrafts,
          attempt: createAttempt.current,
          draft: createDraftRef.current,
          retry: createRetryRef.current,
        });
        dirtyRef.current = Boolean(keepOverall)
          || anyStageDirty(loadedStages.drafts, loadedStages.items)
          || isCreateDraftDirty(nextCreate.draft)
          || nextCreate.attempt !== null;
        explicitReload.current = false;
        mutationRefresh.current = false;
        createAttempt.current = nextCreate.attempt;
        setCreateRetry(nextCreate.retry);
        setCreateDraft(nextCreate.draft);
        if (!preserveDrafts) {
          overallAttempt.current = null;
          stageAttempts.current = {};
        }
        setProgress(loadedProgress.view);
        setOverallStatus(keepOverall ? overallStatusRef.current : loadedProgress.overallStatus);
        setOverallRevision(keepOverall ? overallRevisionRef.current : loadedProgress.revision);
        setItems(loadedStages.items);
        setStageDrafts(loadedStages.drafts);
        setStageRevisions(loadedStages.revisions);
        setTotalPages(stagesData.totalPages);
        setLoadFailed(false);
        setConflict(false);
        setLoadMessage(loadedStages.items.length ? "" : "등록한 전형이 없습니다.");
      } catch (error) {
        if (!abort.signal.aborted && current === loadGeneration.current) {
          explicitReload.current = false;
          mutationRefresh.current = false;
          setLoadFailed(true);
          const text = koreanError(error, "전형·결과를 불러오지 못했습니다.");
          setLoadMessage(!clearView && !text.includes("유지")
            ? `${text} 작성 중인 내용은 유지됩니다.`
            : text);
        }
      } finally {
        if (current === loadGeneration.current) setReloading(false);
      }
    }
    void load();
    return () => abort.abort();
  }, [applicationId, query.page, query.size, queryKey, reload]);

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
  }, [queryKey]);

  function requestReload() {
    if (busy || reloading) return;
    if (!confirmDiscardUnsavedProgress(dirty, text => window.confirm(text))) return;
    explicitReload.current = true;
    setReload(value => value + 1);
  }

  function guardNavigation(event: MouseEvent<HTMLAnchorElement>) {
    if (busy || reloading) {
      event.preventDefault();
      return;
    }
    if (dirty && !confirmDiscardUnsavedProgress(true, text => window.confirm(text))) {
      event.preventDefault();
    }
  }

  function changeCreateDraft(next: StageCreateDraft) {
    setCreateDraft(next);
    setFailed(false);
    setMessage("");
    setConflict(false);
  }

  function changeOverallStatus(next: string) {
    if (!isOverallStatus(next)) return;
    setOverallStatus(next);
    overallAttempt.current = null;
    setFailed(false);
    setMessage("");
    setConflict(false);
  }

  function changeStageDraft(stageId: string, next: StageEditDraft) {
    setStageDrafts(current => ({ ...current, [stageId]: next }));
    stageAttempts.current[stageId] = null;
    setFailed(false);
    setMessage("");
    setConflict(false);
  }

  async function saveOverall(event: FormEvent) {
    event.preventDefault();
    if (!progress || busy || reloading || !writable) return;
    if (!signedIn) {
      setFailed(true);
      setMessage("로그인 상태를 확인한 뒤 저장해 주세요. 작성 중인 내용은 유지됩니다.");
      return;
    }
    const payload = progressEditPayload(overallRevision, overallStatus);
    if (!payload) {
      setFailed(true);
      setMessage("전체 결과 값을 확인해 주세요. 작성 중인 내용은 유지됩니다.");
      return;
    }
    const body = retryProgressEditBody(overallAttempt.current, overallRevision, overallStatus);
    if (!body) return;
    overallAttempt.current = body;
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("전체 결과를 저장하는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(`/api/applications/${applicationId}/progress`, {
        method: "PUT",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: overallAttempt.current,
      });
      const data = await readJson(response);
      if (current !== generation.current) return;
      if (response.status === 409) {
        setConflict(true);
        throw new Error(mutationMessage(409, data, "전체 결과를 저장하지 못했습니다. 작성 중인 내용은 유지됩니다."));
      }
      if (!response.ok) throw new Error(mutationMessage(response.status, data, "전체 결과를 저장하지 못했습니다. 작성 중인 내용은 유지됩니다."));
      if (response.status !== 200 || !isProgressView(data, applicationId) || !progressEditResponseMatches(payload, data, applicationId)) {
        throw new Error("저장 응답을 확인하지 못했습니다. 작성 중인 내용은 유지되며 같은 내용으로 다시 시도해 주세요.");
      }
      overallAttempt.current = null;
      setProgress(data);
      setOverallStatus(data.overallStatus);
      setOverallRevision(data.revision);
      setMessage(isExplicitOverallReopen(progress.overallStatus, data.overallStatus)
        ? "전체 결과를 진행 중으로 다시 열었습니다."
        : "전체 결과를 저장했습니다.");
    } catch (error) {
      if (current !== generation.current || abort.signal.aborted) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 작성 중인 내용은 유지됩니다. 같은 내용으로 다시 시도해 주세요."));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  async function createStage(event: FormEvent) {
    event.preventDefault();
    if (!progress || busy || reloading || !writable) return;
    if (!signedIn) {
      setFailed(true);
      setMessage("로그인 상태를 확인한 뒤 등록해 주세요. 작성 중인 내용은 유지됩니다.");
      return;
    }
    const attempt = nextStageCreateAttempt(createAttempt.current, createDraft, () => crypto.randomUUID());
    if (!attempt) {
      setFailed(true);
      setMessage("전형 종류, 제목, 결과를 확인해 주세요. 작성 중인 내용은 유지됩니다.");
      return;
    }
    createAttempt.current = attempt;
    setCreateRetry(true);
    const payload = stageCreatePayload(attempt.requestId, createDraft);
    if (!payload) return;
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("전형을 등록하는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(`/api/applications/${applicationId}/stages`, {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: JSON.stringify(payload),
      });
      const data = await readJson(response);
      if (current !== generation.current) return;
      if (isConfirmedStageCreateFailure(response.status, problemOf(data)?.code)) {
        createAttempt.current = null;
        setCreateRetry(false);
      }
      if (response.status === 409) setConflict(true);
      if (!response.ok) throw new Error(mutationMessage(response.status, data, "전형을 등록하지 못했습니다. 작성 중인 내용은 유지됩니다."));
      if (response.status !== 201 || !isCreatedStageReplay(data, applicationId)) {
        throw new Error("등록 응답을 확인하지 못했습니다. 작성 중인 내용은 유지되며 같은 요청으로 다시 시도해 주세요.");
      }
      createAttempt.current = null;
      setCreateRetry(false);
      setCreateDraft(EMPTY_STAGE_CREATE_DRAFT);
      setMessage(createReplayNotice(data));
      mutationRefresh.current = true;
      setReload(value => value + 1);
    } catch (error) {
      if (current !== generation.current || abort.signal.aborted) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 작성 중인 내용은 유지됩니다. 같은 요청으로 다시 시도해 주세요."));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  async function saveStage(stage: StageView) {
    if (!progress || busy || reloading || !writable) return;
    if (!signedIn) {
      setFailed(true);
      setMessage("로그인 상태를 확인한 뒤 저장해 주세요. 작성 중인 내용은 유지됩니다.");
      return;
    }
    const draft = stageDrafts[stage.id] ?? draftFromStage(stage);
    const revision = stageRevisions[stage.id] ?? stage.revision;
    const payload = stageEditPayload(revision, draft);
    if (!payload) {
      setFailed(true);
      setMessage("전형 종류, 제목, 결과를 확인해 주세요. 작성 중인 내용은 유지됩니다.");
      return;
    }
    const body = retryStageEditBody(stageAttempts.current[stage.id] ?? null, revision, draft);
    if (!body) return;
    stageAttempts.current[stage.id] = body;
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("전형을 저장하는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(`/api/applications/${applicationId}/stages/${stage.id}`, {
        method: "PUT",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: stageAttempts.current[stage.id],
      });
      const data = await readJson(response);
      if (current !== generation.current) return;
      if (response.status === 409) {
        setConflict(true);
        throw new Error(mutationMessage(409, data, "전형을 저장하지 못했습니다. 작성 중인 내용은 유지됩니다."));
      }
      if (!response.ok) throw new Error(mutationMessage(response.status, data, "전형을 저장하지 못했습니다. 작성 중인 내용은 유지됩니다."));
      if (response.status !== 200 || !isActiveStageView(data, applicationId, stage.id)
        || !stageEditResponseMatches(payload, data, applicationId, stage.id)) {
        throw new Error("저장 응답을 확인하지 못했습니다. 작성 중인 내용은 유지되며 같은 내용으로 다시 시도해 주세요.");
      }
      stageAttempts.current[stage.id] = null;
      setItems(currentItems => currentItems.map(item => item.id === data.id ? data : item));
      setStageDrafts(currentDrafts => ({ ...currentDrafts, [data.id]: draftFromStage(data) }));
      setStageRevisions(currentRevisions => ({ ...currentRevisions, [data.id]: data.revision }));
      setMessage(data.result === "PASSED"
        ? "전형 결과를 저장했습니다. 개별 전형 합격이 전체 최종 합격은 아닙니다."
        : "전형 결과를 저장했습니다.");
    } catch (error) {
      if (current !== generation.current || abort.signal.aborted) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 작성 중인 내용은 유지됩니다. 같은 내용으로 다시 시도해 주세요."));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  async function hideStage(stage: StageView) {
    if (!progress || busy || reloading || !writable) return;
    if (!window.confirm("이 전형을 목록에서 제거할까요? 기록은 숨기며 같은 요청으로 다시 살리지 않습니다.")) return;
    if (!signedIn) {
      setFailed(true);
      setMessage("로그인 상태를 확인한 뒤 제거해 주세요. 작성 중인 내용은 유지됩니다.");
      return;
    }
    const revision = String(stageRevisions[stage.id] ?? stage.revision);
    const current = ++generation.current;
    controller.current?.abort();
    const abort = new AbortController();
    controller.current = abort;
    setBusy(true); setFailed(false); setMessage("전형을 제거하는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      const response = await fetch(`/api/applications/${applicationId}/stages/${stage.id}?revision=${revision}`, {
        method: "DELETE",
        signal: abort.signal,
        headers: { [csrf.headerName]: csrf.token },
      });
      if (current !== generation.current) return;
      if (response.status === 204) {
        setMessage("전형을 목록에서 제거했습니다.");
        mutationRefresh.current = true;
        setReload(value => value + 1);
        return;
      }
      const data = await readJson(response);
      if (current !== generation.current) return;
      if (response.status === 409) setConflict(true);
      throw new Error(mutationMessage(response.status, data, "전형을 제거하지 못했습니다. 기준 버전은 유지됩니다."));
    } catch (error) {
      if (current !== generation.current || abort.signal.aborted) return;
      setFailed(true);
      setMessage(koreanError(error, "연결하지 못했습니다. 기준 버전은 유지됩니다. 같은 내용으로 다시 시도해 주세요."));
    } finally {
      if (current === generation.current) setBusy(false);
    }
  }

  const mailProps = {
    stages: items,
    disabled: busy || reloading || conflict || createRetry,
    planningLink: <Link href={`/applications/${applicationId}/planning`} onClick={guardNavigation}>결과 조회 할 일 등록 화면으로</Link>,
    onApply(id: string, result: "PASSED" | "FAILED") {
      const item = items.find(stage => stage.id === id);
      if (!item && id !== "new") return false;
      const draft = item ? stageDrafts[item.id] ?? draftFromStage(item) : createDraft;
      if (draft.result !== "UNKNOWN" && draft.result !== result &&
        !window.confirm("이미 선택한 전형 결과를 바꿀까요? 저장 전까지는 반영되지 않습니다.")) return false;
      if (item) changeStageDraft(item.id, { ...draft, result });
      else changeCreateDraft({ ...draft, result });
      document.getElementById(item ? `stage-result-${item.id}` : "create-title")?.focus();
      return true;
    },
  };

  return <>
    <section aria-label="로그인 상태">
      <p id="login-status" role="status">{authFailed ? "로그인 상태를 확인하지 못했습니다. 다시 확인해 주세요."
        : !login ? "로그인 상태를 확인하는 중입니다."
        : login.kind === "signed-in" ? `${login.displayName ?? "로그인 사용자"}님으로 로그인했습니다.`
        : login.googleConfigured ? "전형·결과를 기록하려면 먼저 로그인해 주세요."
        : "Google 로그인은 아직 준비 중입니다."}</p>
      {authFailed && <button type="button" onClick={() => setAuthReload(value => value + 1)}>로그인 상태 다시 확인</button>}
      {login?.kind === "signed-out" && login.googleConfigured && <a href={loginUrl}>Google 계정으로 로그인</a>}
    </section>
    <p className="note">시간 경과, 전형 제거, 다른 전형 결과로 전체 최종 상태를 자동 변경하지 않습니다. 최종 결과에서 진행 중으로 되돌리려면 전체 상태를 직접 선택해 저장합니다.</p>
    <p role="status">{loadMessage}</p>
    {loadFailed && <p className="nav-links">
      <button type="button" disabled={busy || reloading} onClick={requestReload}>다시 시도</button>
      <Link href={`/applications/${applicationId}`}>지원 상세</Link>
    </p>}
    {notFound && <p>휴지통에 있는 지원의 전형·결과는 확인할 수 없습니다.</p>}
    {progress && <>
      <p>현재 제출 상태: {progress.submissionStatus === "PREPARING" ? "준비 중" : "지원 완료"}</p>
      {progress.submissionStatus === "PREPARING" && <p className="note">
        준비 중인 지원은 전형·결과를 조회만 할 수 있습니다. 지원 상세에서 지원 완료를 기록한 뒤 직접 기록해 주세요.
      </p>}
      {writable && signedIn && !loadFailed && <div key={applicationId}>
        <GmailInboxPanel key={applicationId} progress={{
          ...mailProps, applicationId, guardNavigation,
          companyName: progress.companyName, postingTitle: progress.postingTitle,
        }} />
        <MailPreview {...mailProps} />
        <MailDemo {...mailProps} />
      </div>}
      <section className="status-card" aria-label="전체 결과">
        <h2>전체 최종 결과</h2>
        <p>현재 전체 상태: {OVERALL_LABELS[progress.overallStatus]} · 저장 번호 {progress.revision}</p>
        {progress.updatedAt && <p className="note">전체 상태 변경 시각 {progress.updatedAt}</p>}
        {writable ? <form onSubmit={saveOverall}>
          <label htmlFor="overall-status">전체 상태</label>
          <select id="overall-status" value={overallStatus} disabled={busy || reloading}
            onChange={event => changeOverallStatus(event.target.value)}>
            {OVERALL_STATUSES.map(status => <option key={status} value={status}>{OVERALL_LABELS[status]}</option>)}
          </select>
          {isExplicitOverallReopen(progress.overallStatus, overallStatus) &&
            <p className="note">진행 중을 선택하면 최종 결과를 다시 열고 저장합니다.</p>}
          <p><button type="submit" disabled={busy || reloading || !signedIn}>{busy ? "저장 중" : "전체 결과 저장"}</button></p>
        </form> : <p>전체 상태: {OVERALL_LABELS[progress.overallStatus]}</p>}
      </section>
      {writable && <form className="status-card" onSubmit={createStage} aria-label="전형 등록">
        <h2>전형 등록</h2>
        <p className="note">같은 종류의 전형을 여러 번 등록할 수 있습니다. 응답을 확인하지 못하면 같은 요청으로 다시 시도합니다.</p>
        <label htmlFor="create-kind">전형 종류</label>
        <select id="create-kind" value={createDraft.kind} disabled={busy || reloading}
          onChange={event => changeCreateDraft({ ...createDraft, kind: event.target.value })}>
          {STAGE_KINDS.map(kind => <option key={kind} value={kind}>{KIND_LABELS[kind]}</option>)}
        </select>
        <p><label htmlFor="create-title">전형 제목 (필수)</label>
          <input id="create-title" value={createDraft.title} maxLength={MAX_STAGE_TITLE} disabled={busy || reloading}
            onChange={event => changeCreateDraft({ ...createDraft, title: event.target.value })} style={{ width: "100%" }} /></p>
        <label htmlFor="create-result">전형 결과</label>
        <select id="create-result" value={createDraft.result} disabled={busy || reloading}
          onChange={event => changeCreateDraft({ ...createDraft, result: event.target.value })}>
          {STAGE_RESULTS.map(result => <option key={result} value={result}>{RESULT_LABELS[result]}</option>)}
        </select>
        {createRetry && <p className="note">이전 등록 요청이 끝나지 않았습니다. 같은 요청으로 다시 시도해 주세요.</p>}
        <p><button type="submit" disabled={busy || reloading || !signedIn}>
          {busy ? "등록 중" : createRetry ? "같은 요청으로 다시 등록" : "전형 등록"}
        </button></p>
      </form>}
      {!loadFailed && items.map(item => {
        const draft = stageDrafts[item.id] ?? draftFromStage(item);
        return <article key={item.id} className="status-card">
          <h2>{item.title}</h2>
          <p>{KIND_LABELS[item.kind]} · {RESULT_LABELS[item.result]} · 순서 {item.position} · 저장 번호 {stageRevisions[item.id] ?? item.revision}</p>
          {writable ? <>
            <label htmlFor={`stage-kind-${item.id}`}>전형 종류</label>
            <select id={`stage-kind-${item.id}`} value={draft.kind} disabled={busy || reloading}
              onChange={event => changeStageDraft(item.id, { ...draft, kind: event.target.value })}>
              {STAGE_KINDS.map(kind => <option key={kind} value={kind}>{KIND_LABELS[kind]}</option>)}
            </select>
            <p><label htmlFor={`stage-title-${item.id}`}>전형 제목</label>
              <input id={`stage-title-${item.id}`} value={draft.title} maxLength={MAX_STAGE_TITLE} disabled={busy || reloading}
                onChange={event => changeStageDraft(item.id, { ...draft, title: event.target.value })} style={{ width: "100%" }} /></p>
            <label htmlFor={`stage-result-${item.id}`}>전형 결과</label>
            <select id={`stage-result-${item.id}`} value={draft.result} disabled={busy || reloading}
              onChange={event => changeStageDraft(item.id, { ...draft, result: event.target.value })}>
              {STAGE_RESULTS.map(result => <option key={result} value={result}>{RESULT_LABELS[result]}</option>)}
            </select>
            <p className="nav-links">
              <button type="button" disabled={busy || reloading || !signedIn} onClick={() => { void saveStage(item); }}>
                {busy ? "저장 중" : "전형 저장"}
              </button>
              <button type="button" disabled={busy || reloading || !signedIn} onClick={() => { void hideStage(item); }}>
                전형 제거
              </button>
            </p>
          </> : <p className="note">준비 중에는 전형 내용을 바꿀 수 없습니다.</p>}
        </article>;
      })}
      <p role={failed ? "alert" : "status"} aria-live="polite">{message}</p>
      {conflict && <p className="nav-links">
        <button type="button" disabled={busy || reloading} onClick={requestReload}>최신 내용 다시 확인</button>
        <button type="button" disabled={busy} onClick={() => { setConflict(false); setMessage("작성 중인 내용과 기준 버전을 유지합니다."); }}>취소</button>
      </p>}
      {!loadFailed && <nav aria-label="전형 페이지" className="nav-links">
        {query.page > 0
          ? <Link href={progressHref(applicationId, withStagePage(query, query.page - 1))} onClick={guardNavigation}>이전</Link>
          : <span>이전</span>}
        <span>{query.page + 1} 페이지</span>
        {query.page + 1 < totalPages
          ? <Link href={progressHref(applicationId, withStagePage(query, query.page + 1))} onClick={guardNavigation}>다음</Link>
          : <span>다음</span>}
      </nav>}
      <p className="nav-links">
        <button type="button" disabled={busy || reloading} onClick={requestReload}>최신 내용 다시 확인</button>
      </p>
    </>}
  </>;
}

export function InvalidStageList({ applicationId }: { applicationId: string }) {
  return <>
    <p role="alert">주소의 조회 조건을 확인할 수 없습니다.</p>
    <p><Link href={`/applications/${applicationId}/progress`}>기본 전형 목록으로 돌아가기</Link></p>
  </>;
}
