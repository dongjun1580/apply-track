"use client";

import Link from "@/app/applications/application-link";
import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import { isApplication, type ApplicationDetail } from "@/lib/application-response";
import { isProgressView, isStagePage, type ProgressView, type StageView } from "@/lib/application-progress-response";
import { koreanError, problemOf, readCsrf, readJson } from "@/lib/browser-api";
import { loginReadiness, type LoginReadiness } from "@/lib/login-readiness";
import {
  confirmDiscardUnsavedPlanning, createScheduleReplayNotice,
  createTaskReplayNotice, draftFromSchedule, draftFromTask, EMPTY_SCHEDULE_CREATE_DRAFT,
  EMPTY_TASK_CREATE_DRAFT, hasUnsavedPlanningInput, isConfirmedScheduleCreateFailure,
  isConfirmedTaskCreateFailure, isScheduleCreateDraftDirty, isScheduleDraftDirty, isTaskCreateDraftDirty,
  isTaskDraftDirty, invalidateInflightItemGenerations, nextScheduleCreateAttempt, nextTaskCreateAttempt,
  parentPlanningStateMatches, retryScheduleEditBody, retryTaskEditBody, scheduleCreateStateAfterLoad,
  scheduleListStateAfterLoad, scheduleWritesAllowed, shouldApplyPlanningFetch,
  shouldClearPlanningOnLoad, shouldLoadNextStagePage, STAGE_DROPDOWN_PAGE_SIZE, stageOptionsForSchedule,
  taskCreateStateAfterLoad, taskListStateAfterLoad, taskWritesAllowed,
  type ScheduleCreateAttempt, type TaskCreateAttempt,
} from "@/lib/planning-draft";
import {
  planningHref, withSchedulePage, withTaskPage, type PlanningUiQuery,
} from "@/lib/planning-query";
import {
  isSafePlanningUrl, kstMinuteFromStartsAt, scheduleCreatePayload, scheduleEditPayload, scheduleEditResponseMatches,
  taskCreatePayload, taskEditPayload, taskEditResponseMatches,
  type ScheduleCreateDraft, type ScheduleEditDraft, type TaskCreateDraft, type TaskEditDraft,
} from "@/lib/planning-request";
import {
  isActiveScheduleView, isActiveTaskView, isCreatedScheduleReplay, isCreatedTaskReplay,
  isSchedulePage, isTaskPage, MAX_PLANNING_DETAIL, MAX_PLANNING_NOTES, MAX_PLANNING_TITLE,
  SCHEDULE_STATUSES, TASK_STATUSES, type ScheduleStatus, type ScheduleView, type TaskStatus, type TaskView,
} from "@/lib/planning-response";

const SCHEDULE_STATUS_LABELS: Record<ScheduleStatus, string> = {
  PLANNED: "예정",
  COMPLETED: "완료",
  CANCELLED: "취소",
};

const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  OPEN: "미완료",
  COMPLETED: "완료",
};

function mutationMessage(status: number, data: unknown, fallback: string): string {
  const problem = problemOf(data);
  if (status === 401) return "로그인이 필요합니다. 작성 중인 내용은 유지됩니다.";
  if (status === 404) return "지원, 일정, 할 일 또는 전형을 찾지 못했습니다. 작성 중인 내용은 유지됩니다.";
  if (status === 409 && problem?.code === "REVISION_CONFLICT") {
    return "다른 변경이 있어 저장하지 못했습니다. 작성 중인 내용과 기준 버전은 유지됩니다. 최신 내용을 다시 확인해 주세요.";
  }
  if (status === 409 && problem?.code === "REQUEST_CONFLICT") {
    return "같은 요청으로 다른 내용이 이미 처리되었습니다. 작성 중인 내용은 유지됩니다.";
  }
  if (status === 409 && problem?.code === "APPLICATION_NOT_SUBMITTED") {
    return "지원 완료를 기록한 뒤에만 일정을 저장할 수 있습니다. 작성 중인 내용은 유지됩니다.";
  }
  if (status === 400 && (problem?.code === "INVALID_SCHEDULE" || problem?.code === "INVALID_TASK")) {
    return "입력한 일정·할 일 내용을 확인해 주세요. 작성 중인 내용은 유지됩니다.";
  }
  return typeof problem?.detail === "string" ? problem.detail : fallback;
}

function formatKst(startsAt: string): string {
  const minute = kstMinuteFromStartsAt(startsAt);
  return minute ? `${minute.replace("T", " ")} 한국 시간` : startsAt;
}

function SafeExternalLink({ href }: { href: string }) {
  if (!href) return null;
  if (!isSafePlanningUrl(href)) return <>{href}</>;
  return <a href={href} target="_blank" rel="noopener noreferrer">{href}</a>;
}

function mutationCurrent(
  generation: number,
  currentGeneration: number,
  abort: AbortController,
): boolean {
  return shouldApplyPlanningFetch({
    generation,
    currentGeneration,
    aborted: abort.signal.aborted,
  });
}

function anyScheduleDirty(drafts: Record<string, ScheduleEditDraft>, items: ScheduleView[]): boolean {
  return items.some(item => {
    const draft = drafts[item.id];
    return draft ? isScheduleDraftDirty(draft, item) : false;
  });
}

function anyTaskDirty(drafts: Record<string, TaskEditDraft>, items: TaskView[]): boolean {
  return items.some(item => {
    const draft = drafts[item.id];
    return draft ? isTaskDraftDirty(draft, item) : false;
  });
}

function anyBusyFlag(flags: Record<string, boolean>): boolean {
  return Object.values(flags).some(Boolean);
}

export default function PlanningScreen({
  applicationId,
  query,
  loginUrl,
}: {
  applicationId: string;
  query: PlanningUiQuery;
  loginUrl: string;
}) {
  const [login, setLogin] = useState<LoginReadiness | null>(null);
  const [authFailed, setAuthFailed] = useState(false);
  const [authReload, setAuthReload] = useState(0);
  const [application, setApplication] = useState<ApplicationDetail | null>(null);
  const [progress, setProgress] = useState<ProgressView | null>(null);
  const [stages, setStages] = useState<StageView[]>([]);
  const [stageLoadMessage, setStageLoadMessage] = useState("전형을 불러오는 중입니다.");
  const [schedules, setSchedules] = useState<ScheduleView[]>([]);
  const [tasks, setTasks] = useState<TaskView[]>([]);
  const [scheduleTotalPages, setScheduleTotalPages] = useState(0);
  const [taskTotalPages, setTaskTotalPages] = useState(0);
  const [scheduleDrafts, setScheduleDrafts] = useState<Record<string, ScheduleEditDraft>>({});
  const [taskDrafts, setTaskDrafts] = useState<Record<string, TaskEditDraft>>({});
  const [scheduleRevisions, setScheduleRevisions] = useState<Record<string, number>>({});
  const [taskRevisions, setTaskRevisions] = useState<Record<string, number>>({});
  const [scheduleCreateDraft, setScheduleCreateDraft] = useState<ScheduleCreateDraft>(EMPTY_SCHEDULE_CREATE_DRAFT);
  const [taskCreateDraft, setTaskCreateDraft] = useState<TaskCreateDraft>(EMPTY_TASK_CREATE_DRAFT);
  const [parentMessage, setParentMessage] = useState("불러오는 중입니다.");
  const [scheduleMessage, setScheduleMessage] = useState("일정을 불러오는 중입니다.");
  const [taskMessage, setTaskMessage] = useState("할 일을 불러오는 중입니다.");
  const [parentFailed, setParentFailed] = useState(false);
  const [scheduleFailed, setScheduleFailed] = useState(false);
  const [taskFailed, setTaskFailed] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [reload, setReload] = useState(0);
  const [parentLoading, setReloading] = useState(false);
  const [scheduleLoading, setScheduleLoading] = useState(true);
  const [taskLoading, setTaskLoading] = useState(true);
  const reloading = parentLoading || scheduleLoading || taskLoading;
  const [scheduleCreateBusy, setScheduleCreateBusy] = useState(false);
  const [taskCreateBusy, setTaskCreateBusy] = useState(false);
  const [scheduleBusy, setScheduleBusy] = useState<Record<string, boolean>>({});
  const [taskBusy, setTaskBusy] = useState<Record<string, boolean>>({});
  const [scheduleCreateError, setScheduleCreateError] = useState("");
  const [taskCreateError, setTaskCreateError] = useState("");
  const [scheduleErrors, setScheduleErrors] = useState<Record<string, string>>({});
  const [taskErrors, setTaskErrors] = useState<Record<string, string>>({});
  const [conflict, setConflict] = useState(false);
  const [scheduleCreateRetry, setScheduleCreateRetry] = useState(false);
  const [taskCreateRetry, setTaskCreateRetry] = useState(false);
  const scheduleCreateAttempt = useRef<ScheduleCreateAttempt | null>(null);
  const taskCreateAttempt = useRef<TaskCreateAttempt | null>(null);
  const scheduleAttempts = useRef<Record<string, string | null>>({});
  const taskAttempts = useRef<Record<string, string | null>>({});
  const scheduleCreateGeneration = useRef(0);
  const taskCreateGeneration = useRef(0);
  const scheduleGenerations = useRef<Record<string, number>>({});
  const taskGenerations = useRef<Record<string, number>>({});
  const scheduleCreateController = useRef<AbortController | null>(null);
  const taskCreateController = useRef<AbortController | null>(null);
  const scheduleControllers = useRef<Record<string, AbortController>>({});
  const taskControllers = useRef<Record<string, AbortController>>({});
  const parentGeneration = useRef(0);
  const stageGeneration = useRef(0);
  const scheduleLoadGeneration = useRef(0);
  const taskLoadGeneration = useRef(0);
  const loadedApplicationId = useRef<string | null>(null);
  const loadedScheduleKey = useRef<string | null>(null);
  const loadedTaskKey = useRef<string | null>(null);
  const explicitReload = useRef(false);
  const explicitReloadPending = useRef(0);
  const schedulesRef = useRef<ScheduleView[]>([]);
  const tasksRef = useRef<TaskView[]>([]);
  const scheduleDraftsRef = useRef<Record<string, ScheduleEditDraft>>({});
  const taskDraftsRef = useRef<Record<string, TaskEditDraft>>({});
  const scheduleRevisionsRef = useRef<Record<string, number>>({});
  const taskRevisionsRef = useRef<Record<string, number>>({});
  const scheduleCreateDraftRef = useRef<ScheduleCreateDraft>(EMPTY_SCHEDULE_CREATE_DRAFT);
  const taskCreateDraftRef = useRef<TaskCreateDraft>(EMPTY_TASK_CREATE_DRAFT);
  const scheduleCreateRetryRef = useRef(false);
  const taskCreateRetryRef = useRef(false);
  const scheduleKey = `${applicationId}|${query.schedulePage}`;
  const taskKey = `${applicationId}|${query.taskPage}`;

  const signedIn = login?.kind === "signed-in";
  const scheduleWritable = scheduleWritesAllowed(progress?.submissionStatus);
  const taskWritable = taskWritesAllowed(progress?.submissionStatus);
  const scheduleCreateDirty = isScheduleCreateDraftDirty(scheduleCreateDraft);
  const taskCreateDirty = isTaskCreateDraftDirty(taskCreateDraft);
  const scheduleDirty = anyScheduleDirty(scheduleDrafts, schedules);
  const taskDirty = anyTaskDirty(taskDrafts, tasks);
  const dirty = hasUnsavedPlanningInput({ scheduleCreateDirty, taskCreateDirty, scheduleDirty, taskDirty });
  const busy = scheduleCreateBusy || taskCreateBusy || anyBusyFlag(scheduleBusy) || anyBusyFlag(taskBusy);
  schedulesRef.current = schedules;
  tasksRef.current = tasks;
  scheduleDraftsRef.current = scheduleDrafts;
  taskDraftsRef.current = taskDrafts;
  scheduleRevisionsRef.current = scheduleRevisions;
  taskRevisionsRef.current = taskRevisions;
  scheduleCreateDraftRef.current = scheduleCreateDraft;
  taskCreateDraftRef.current = taskCreateDraft;
  scheduleCreateRetryRef.current = scheduleCreateRetry;
  taskCreateRetryRef.current = taskCreateRetry;

  function finishExplicitReload() {
    if (!explicitReload.current) return;
    explicitReloadPending.current -= 1;
    if (explicitReloadPending.current <= 0) explicitReload.current = false;
  }

  function abortScheduleMutations() {
    scheduleCreateGeneration.current += 1;
    scheduleCreateController.current?.abort();
    scheduleGenerations.current = invalidateInflightItemGenerations(
      scheduleGenerations.current, Object.keys(scheduleControllers.current),
    );
    for (const controller of Object.values(scheduleControllers.current)) controller.abort();
    scheduleControllers.current = {};
    setScheduleCreateBusy(false);
    setScheduleBusy({});
  }

  function abortTaskMutations() {
    taskCreateGeneration.current += 1;
    taskCreateController.current?.abort();
    taskGenerations.current = invalidateInflightItemGenerations(
      taskGenerations.current, Object.keys(taskControllers.current),
    );
    for (const controller of Object.values(taskControllers.current)) controller.abort();
    taskControllers.current = {};
    setTaskCreateBusy(false);
    setTaskBusy({});
  }

  function abortMutations() {
    abortScheduleMutations();
    abortTaskMutations();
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
        if (abort.signal.aborted) return;
        if (!config.ok) throw new Error("로그인 상태 확인 실패");
        const sessionBody: unknown = session.ok ? await session.json() : null;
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
    const current = ++parentGeneration.current;
    const applicationChanged = loadedApplicationId.current !== null && loadedApplicationId.current !== applicationId;
    const firstLoad = loadedApplicationId.current === null;
    loadedApplicationId.current = applicationId;
    if (applicationChanged || firstLoad) {
      abortMutations();
      explicitReload.current = false;
      if (applicationChanged || !scheduleCreateAttempt.current) {
        scheduleCreateAttempt.current = null;
        setScheduleCreateRetry(false);
        setScheduleCreateDraft(EMPTY_SCHEDULE_CREATE_DRAFT);
      }
      if (applicationChanged || !taskCreateAttempt.current) {
        taskCreateAttempt.current = null;
        setTaskCreateRetry(false);
        setTaskCreateDraft(EMPTY_TASK_CREATE_DRAFT);
      }
      setApplication(null); setProgress(null); setStages([]);
      setParentFailed(false); setNotFound(false);
      setParentMessage("불러오는 중입니다.");
      setStageLoadMessage("전형을 불러오는 중입니다.");
      setConflict(false);
    }
    setReloading(true);
    async function loadParent() {
      try {
        const [applicationResponse, progressResponse] = await Promise.all([
          fetch(`/api/applications/${applicationId}`, { signal: abort.signal, cache: "no-store" }),
          fetch(`/api/applications/${applicationId}/progress`, { signal: abort.signal, cache: "no-store" }),
        ]);
        if (abort.signal.aborted || current !== parentGeneration.current) return;
        if (!applicationResponse.ok || !progressResponse.ok) {
          const status = !applicationResponse.ok ? applicationResponse.status : progressResponse.status;
          if (status === 404) {
            setNotFound(true);
            setParentFailed(true);
            setParentMessage("지원 정보를 찾지 못했습니다.");
            return;
          }
          throw new Error(status === 401
            ? "로그인 후 일정·할 일을 확인할 수 있습니다."
            : "지원 정보를 불러오지 못했습니다.");
        }
        const applicationData: unknown = await applicationResponse.json();
        if (abort.signal.aborted || current !== parentGeneration.current) return;
        const progressData: unknown = await progressResponse.json();
        if (abort.signal.aborted || current !== parentGeneration.current) return;
        if (!isApplication(applicationData) || applicationData.id !== applicationId) {
          throw new Error("지원 응답을 확인하지 못했습니다.");
        }
        if (!isProgressView(progressData, applicationId)
          || !parentPlanningStateMatches(applicationData, progressData, applicationId)) {
          throw new Error("진행 상태 응답을 확인하지 못했습니다.");
        }
        setApplication(applicationData);
        setProgress(progressData);
        setParentFailed(false);
        setParentMessage("");
      } catch (error) {
        if (!abort.signal.aborted && current === parentGeneration.current) {
          setParentFailed(true);
          setParentMessage(koreanError(error, "지원 정보를 불러오지 못했습니다."));
        }
      }
    }
    async function loadStages() {
      const stageCurrent = ++stageGeneration.current;
      try {
        const collected: StageView[] = [];
        let page = 0;
        while (true) {
          const response = await fetch(
            `/api/applications/${applicationId}/stages?page=${page}&size=${STAGE_DROPDOWN_PAGE_SIZE}`,
            { signal: abort.signal, cache: "no-store" },
          );
          if (abort.signal.aborted || stageCurrent !== stageGeneration.current) return;
          if (!response.ok) {
            throw new Error(response.status === 401
              ? "로그인 후 전형을 확인할 수 있습니다."
              : "전형 목록을 불러오지 못했습니다.");
          }
          const data: unknown = await response.json();
          if (abort.signal.aborted || stageCurrent !== stageGeneration.current) return;
          if (!isStagePage(data, applicationId) || data.page !== page || data.size !== STAGE_DROPDOWN_PAGE_SIZE) {
            throw new Error("전형 목록 응답을 확인하지 못했습니다.");
          }
          collected.push(...data.items);
          if (!shouldLoadNextStagePage(page, data.totalPages)) break;
          page += 1;
        }
        setStages(collected);
        setStageLoadMessage(collected.length ? "" : "등록한 전형이 없습니다.");
      } catch (error) {
        if (!abort.signal.aborted && stageCurrent === stageGeneration.current) {
          setStages([]);
          setStageLoadMessage(koreanError(error, "전형 목록을 불러오지 못했습니다."));
        }
      }
    }
    void Promise.all([loadParent(), loadStages()]).finally(() => {
      if (current === parentGeneration.current) setReloading(false);
    });
    return () => abort.abort();
  }, [applicationId, reload]);

  useEffect(() => {
    const abort = new AbortController();
    const current = ++scheduleLoadGeneration.current;
    setScheduleLoading(true);
    const identityChanged = loadedScheduleKey.current !== null && loadedScheduleKey.current !== scheduleKey;
    const firstLoad = loadedScheduleKey.current === null;
    loadedScheduleKey.current = scheduleKey;
    if (identityChanged) {
      abortScheduleMutations();
      scheduleAttempts.current = {};
    }
    const clearView = shouldClearPlanningOnLoad(schedulesRef.current.length > 0 || firstLoad, identityChanged || firstLoad);
    if (clearView) {
      schedulesRef.current = [];
      scheduleDraftsRef.current = {};
      scheduleRevisionsRef.current = {};
      setSchedules([]); setScheduleTotalPages(0); setScheduleDrafts({}); setScheduleRevisions({});
      setScheduleFailed(false); setScheduleMessage("일정을 불러오는 중입니다.");
    } else {
      setScheduleFailed(false);
      setScheduleMessage("최신 일정을 불러오는 중입니다. 작성 중인 내용은 유지됩니다.");
    }
    async function load() {
      try {
        const response = await fetch(
          `/api/applications/${applicationId}/schedules?page=${query.schedulePage}&size=20`,
          { signal: abort.signal, cache: "no-store" },
        );
        if (abort.signal.aborted || current !== scheduleLoadGeneration.current) return;
        if (!response.ok) {
          throw new Error(response.status === 401
            ? "로그인 후 일정을 확인할 수 있습니다."
            : response.status === 404
              ? "지원 정보를 찾지 못했습니다."
              : "일정을 불러오지 못했습니다.");
        }
        const data: unknown = await response.json();
        if (abort.signal.aborted || current !== scheduleLoadGeneration.current) return;
        if (!shouldApplyPlanningFetch({
          generation: current,
          currentGeneration: scheduleLoadGeneration.current,
          aborted: abort.signal.aborted,
        })) {
          return;
        }
        if (!isSchedulePage(data, applicationId) || data.page !== query.schedulePage || data.size !== 20) {
          throw new Error("일정 목록 응답을 확인하지 못했습니다.");
        }
        const preserveDrafts = !explicitReload.current;
        const loaded = scheduleListStateAfterLoad({
          failed: false,
          explicitReload: explicitReload.current,
          previousItems: schedulesRef.current,
          previousDrafts: scheduleDraftsRef.current,
          previousRevisions: scheduleRevisionsRef.current,
          loadedItems: data.items,
        });
        const nextCreate = scheduleCreateStateAfterLoad({
          applicationChanged: false,
          discardDrafts: explicitReload.current,
          attempt: scheduleCreateAttempt.current,
          draft: scheduleCreateDraftRef.current,
          retry: scheduleCreateRetryRef.current,
        });
        scheduleCreateAttempt.current = nextCreate.attempt;
        setScheduleCreateRetry(nextCreate.retry);
        setScheduleCreateDraft(nextCreate.draft);
        if (!preserveDrafts) scheduleAttempts.current = {};
        setSchedules(loaded.items);
        setScheduleDrafts(loaded.drafts);
        setScheduleRevisions(loaded.revisions);
        setScheduleTotalPages(data.totalPages);
        setScheduleFailed(false);
        setScheduleMessage(loaded.items.length ? "" : "등록한 일정이 없습니다.");
        finishExplicitReload();
      } catch (error) {
        if (!abort.signal.aborted && current === scheduleLoadGeneration.current) {
          const kept = scheduleListStateAfterLoad({
            failed: true,
            explicitReload: explicitReload.current,
            previousItems: schedulesRef.current,
            previousDrafts: scheduleDraftsRef.current,
            previousRevisions: scheduleRevisionsRef.current,
            loadedItems: [],
          });
          setSchedules(kept.items);
          setScheduleDrafts(kept.drafts);
          setScheduleRevisions(kept.revisions);
          finishExplicitReload();
          setScheduleFailed(true);
          const text = koreanError(error, "일정을 불러오지 못했습니다.");
          setScheduleMessage(!clearView && !text.includes("유지")
            ? `${text} 작성 중인 내용은 유지됩니다.`
            : text);
        }
      } finally {
        if (!abort.signal.aborted && current === scheduleLoadGeneration.current) setScheduleLoading(false);
      }
    }
    void load();
    return () => abort.abort();
  }, [applicationId, query.schedulePage, scheduleKey, reload]);

  useEffect(() => {
    const abort = new AbortController();
    const current = ++taskLoadGeneration.current;
    setTaskLoading(true);
    const identityChanged = loadedTaskKey.current !== null && loadedTaskKey.current !== taskKey;
    const firstLoad = loadedTaskKey.current === null;
    loadedTaskKey.current = taskKey;
    if (identityChanged) {
      abortTaskMutations();
      taskAttempts.current = {};
    }
    const clearView = shouldClearPlanningOnLoad(tasksRef.current.length > 0 || firstLoad, identityChanged || firstLoad);
    if (clearView) {
      tasksRef.current = [];
      taskDraftsRef.current = {};
      taskRevisionsRef.current = {};
      setTasks([]); setTaskTotalPages(0); setTaskDrafts({}); setTaskRevisions({});
      setTaskFailed(false); setTaskMessage("할 일을 불러오는 중입니다.");
    } else {
      setTaskFailed(false);
      setTaskMessage("최신 할 일을 불러오는 중입니다. 작성 중인 내용은 유지됩니다.");
    }
    async function load() {
      try {
        const response = await fetch(
          `/api/applications/${applicationId}/tasks?page=${query.taskPage}&size=20`,
          { signal: abort.signal, cache: "no-store" },
        );
        if (abort.signal.aborted || current !== taskLoadGeneration.current) return;
        if (!response.ok) {
          throw new Error(response.status === 401
            ? "로그인 후 할 일을 확인할 수 있습니다."
            : response.status === 404
              ? "지원 정보를 찾지 못했습니다."
              : "할 일을 불러오지 못했습니다.");
        }
        const data: unknown = await response.json();
        if (abort.signal.aborted || current !== taskLoadGeneration.current) return;
        if (!shouldApplyPlanningFetch({
          generation: current,
          currentGeneration: taskLoadGeneration.current,
          aborted: abort.signal.aborted,
        })) {
          return;
        }
        if (!isTaskPage(data, applicationId) || data.page !== query.taskPage || data.size !== 20) {
          throw new Error("할 일 목록 응답을 확인하지 못했습니다.");
        }
        const preserveDrafts = !explicitReload.current;
        const loaded = taskListStateAfterLoad({
          failed: false,
          explicitReload: explicitReload.current,
          previousItems: tasksRef.current,
          previousDrafts: taskDraftsRef.current,
          previousRevisions: taskRevisionsRef.current,
          loadedItems: data.items,
        });
        const nextCreate = taskCreateStateAfterLoad({
          applicationChanged: false,
          discardDrafts: explicitReload.current,
          attempt: taskCreateAttempt.current,
          draft: taskCreateDraftRef.current,
          retry: taskCreateRetryRef.current,
        });
        taskCreateAttempt.current = nextCreate.attempt;
        setTaskCreateRetry(nextCreate.retry);
        setTaskCreateDraft(nextCreate.draft);
        if (!preserveDrafts) taskAttempts.current = {};
        setTasks(loaded.items);
        setTaskDrafts(loaded.drafts);
        setTaskRevisions(loaded.revisions);
        setTaskTotalPages(data.totalPages);
        setTaskFailed(false);
        setTaskMessage(loaded.items.length ? "" : "등록한 할 일이 없습니다.");
        finishExplicitReload();
      } catch (error) {
        if (!abort.signal.aborted && current === taskLoadGeneration.current) {
          const kept = taskListStateAfterLoad({
            failed: true,
            explicitReload: explicitReload.current,
            previousItems: tasksRef.current,
            previousDrafts: taskDraftsRef.current,
            previousRevisions: taskRevisionsRef.current,
            loadedItems: [],
          });
          setTasks(kept.items);
          setTaskDrafts(kept.drafts);
          setTaskRevisions(kept.revisions);
          finishExplicitReload();
          setTaskFailed(true);
          const text = koreanError(error, "할 일을 불러오지 못했습니다.");
          setTaskMessage(!clearView && !text.includes("유지")
            ? `${text} 작성 중인 내용은 유지됩니다.`
            : text);
        }
      } finally {
        if (!abort.signal.aborted && current === taskLoadGeneration.current) setTaskLoading(false);
      }
    }
    void load();
    return () => abort.abort();
  }, [applicationId, query.taskPage, taskKey, reload]);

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
    parentGeneration.current += 1;
    stageGeneration.current += 1;
    scheduleLoadGeneration.current += 1;
    taskLoadGeneration.current += 1;
    abortMutations();
  }, [applicationId]);

  function requestReload() {
    if (busy || reloading) return;
    if (!confirmDiscardUnsavedPlanning(dirty, text => window.confirm(text))) return;
    explicitReload.current = true;
    explicitReloadPending.current = 2;
    setReload(value => value + 1);
  }

  function guardNavigation(event: MouseEvent<HTMLAnchorElement>) {
    if (busy || reloading) {
      event.preventDefault();
      return;
    }
    if (dirty && !confirmDiscardUnsavedPlanning(true, text => window.confirm(text))) {
      event.preventDefault();
    }
  }

  function changeScheduleCreateDraft(next: ScheduleCreateDraft) {
    setScheduleCreateDraft(next);
    setScheduleCreateError("");
    setConflict(false);
  }

  function changeTaskCreateDraft(next: TaskCreateDraft) {
    setTaskCreateDraft(next);
    setTaskCreateError("");
    setConflict(false);
  }

  function changeScheduleDraft(scheduleId: string, next: ScheduleEditDraft) {
    setScheduleDrafts(current => ({ ...current, [scheduleId]: next }));
    scheduleAttempts.current[scheduleId] = null;
    setScheduleErrors(current => ({ ...current, [scheduleId]: "" }));
    setConflict(false);
  }

  function changeTaskDraft(taskId: string, next: TaskEditDraft) {
    setTaskDrafts(current => ({ ...current, [taskId]: next }));
    taskAttempts.current[taskId] = null;
    setTaskErrors(current => ({ ...current, [taskId]: "" }));
    setConflict(false);
  }

  async function createSchedule(event: FormEvent) {
    event.preventDefault();
    if (!progress || scheduleCreateBusy || reloading || !scheduleWritable) return;
    if (!signedIn) {
      setScheduleCreateError("로그인 상태를 확인한 뒤 등록해 주세요. 작성 중인 내용은 유지됩니다.");
      return;
    }
    const attempt = nextScheduleCreateAttempt(scheduleCreateAttempt.current, scheduleCreateDraft, () => crypto.randomUUID());
    if (!attempt) {
      setScheduleCreateError("일정 제목, 시작 일시, 상태를 확인해 주세요. 작성 중인 내용은 유지됩니다.");
      return;
    }
    scheduleCreateAttempt.current = attempt;
    setScheduleCreateRetry(true);
    const payload = scheduleCreatePayload(attempt.requestId, scheduleCreateDraft);
    if (!payload) return;
    const current = ++scheduleCreateGeneration.current;
    scheduleCreateController.current?.abort();
    const abort = new AbortController();
    scheduleCreateController.current = abort;
    setScheduleCreateBusy(true); setScheduleCreateError("일정을 등록하는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      if (!mutationCurrent(current, scheduleCreateGeneration.current, abort)) return;
      const response = await fetch(`/api/applications/${applicationId}/schedules`, {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: JSON.stringify(payload),
      });
      if (!mutationCurrent(current, scheduleCreateGeneration.current, abort)) return;
      const data = await readJson(response);
      if (!mutationCurrent(current, scheduleCreateGeneration.current, abort)) return;
      if (isConfirmedScheduleCreateFailure(response.status, problemOf(data)?.code)) {
        scheduleCreateAttempt.current = null;
        setScheduleCreateRetry(false);
      }
      if (response.status === 409) setConflict(true);
      if (!response.ok) throw new Error(mutationMessage(response.status, data, "일정을 등록하지 못했습니다. 작성 중인 내용은 유지됩니다."));
      if (response.status !== 201 || !isCreatedScheduleReplay(data, applicationId)) {
        throw new Error("등록 응답을 확인하지 못했습니다. 작성 중인 내용은 유지되며 다시 시도해 주세요.");
      }
      scheduleCreateAttempt.current = null;
      setScheduleCreateRetry(false);
      setScheduleCreateDraft(EMPTY_SCHEDULE_CREATE_DRAFT);
      setScheduleCreateError(createScheduleReplayNotice(data));
      setReload(value => value + 1);
    } catch (error) {
      if (!mutationCurrent(current, scheduleCreateGeneration.current, abort)) return;
      setScheduleCreateError(koreanError(error, "연결하지 못했습니다. 작성 중인 내용은 유지됩니다. 다시 시도해 주세요."));
    } finally {
      if (mutationCurrent(current, scheduleCreateGeneration.current, abort)) setScheduleCreateBusy(false);
    }
  }

  async function createTask(event: FormEvent) {
    event.preventDefault();
    if (!progress || taskCreateBusy || reloading || !taskWritable) return;
    if (!signedIn) {
      setTaskCreateError("로그인 상태를 확인한 뒤 등록해 주세요. 작성 중인 내용은 유지됩니다.");
      return;
    }
    const attempt = nextTaskCreateAttempt(taskCreateAttempt.current, taskCreateDraft, () => crypto.randomUUID());
    if (!attempt) {
      setTaskCreateError("할 일 제목과 상태를 확인해 주세요. 작성 중인 내용은 유지됩니다.");
      return;
    }
    taskCreateAttempt.current = attempt;
    setTaskCreateRetry(true);
    const payload = taskCreatePayload(attempt.requestId, taskCreateDraft);
    if (!payload) return;
    const current = ++taskCreateGeneration.current;
    taskCreateController.current?.abort();
    const abort = new AbortController();
    taskCreateController.current = abort;
    setTaskCreateBusy(true); setTaskCreateError("할 일을 등록하는 중입니다.");
    try {
      const csrf = await readCsrf(abort.signal);
      if (!mutationCurrent(current, taskCreateGeneration.current, abort)) return;
      const response = await fetch(`/api/applications/${applicationId}/tasks`, {
        method: "POST",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: JSON.stringify(payload),
      });
      if (!mutationCurrent(current, taskCreateGeneration.current, abort)) return;
      const data = await readJson(response);
      if (!mutationCurrent(current, taskCreateGeneration.current, abort)) return;
      if (isConfirmedTaskCreateFailure(response.status, problemOf(data)?.code)) {
        taskCreateAttempt.current = null;
        setTaskCreateRetry(false);
      }
      if (response.status === 409) setConflict(true);
      if (!response.ok) throw new Error(mutationMessage(response.status, data, "할 일을 등록하지 못했습니다. 작성 중인 내용은 유지됩니다."));
      if (response.status !== 201 || !isCreatedTaskReplay(data, applicationId)) {
        throw new Error("등록 응답을 확인하지 못했습니다. 작성 중인 내용은 유지되며 다시 시도해 주세요.");
      }
      taskCreateAttempt.current = null;
      setTaskCreateRetry(false);
      setTaskCreateDraft(EMPTY_TASK_CREATE_DRAFT);
      setTaskCreateError(createTaskReplayNotice(data));
      setReload(value => value + 1);
    } catch (error) {
      if (!mutationCurrent(current, taskCreateGeneration.current, abort)) return;
      setTaskCreateError(koreanError(error, "연결하지 못했습니다. 작성 중인 내용은 유지됩니다. 다시 시도해 주세요."));
    } finally {
      if (mutationCurrent(current, taskCreateGeneration.current, abort)) setTaskCreateBusy(false);
    }
  }

  async function saveSchedule(schedule: ScheduleView) {
    if (!progress || scheduleBusy[schedule.id] || reloading || !scheduleWritable) return;
    if (!signedIn) {
      setScheduleErrors(current => ({ ...current, [schedule.id]: "로그인 상태를 확인한 뒤 저장해 주세요. 작성 중인 내용은 유지됩니다." }));
      return;
    }
    const draft = scheduleDrafts[schedule.id] ?? draftFromSchedule(schedule);
    const revision = scheduleRevisions[schedule.id] ?? schedule.revision;
    const payload = scheduleEditPayload(revision, draft);
    if (!payload) {
      setScheduleErrors(current => ({ ...current, [schedule.id]: "일정 제목, 시작 일시, 상태를 확인해 주세요. 작성 중인 내용은 유지됩니다." }));
      return;
    }
    const body = retryScheduleEditBody(scheduleAttempts.current[schedule.id] ?? null, revision, draft);
    if (!body) return;
    scheduleAttempts.current[schedule.id] = body;
    const current = (scheduleGenerations.current[schedule.id] ?? 0) + 1;
    scheduleGenerations.current[schedule.id] = current;
    scheduleControllers.current[schedule.id]?.abort();
    const abort = new AbortController();
    scheduleControllers.current[schedule.id] = abort;
    setScheduleBusy(flags => ({ ...flags, [schedule.id]: true }));
    setScheduleErrors(currentErrors => ({ ...currentErrors, [schedule.id]: "일정을 저장하는 중입니다." }));
    try {
      const csrf = await readCsrf(abort.signal);
      if (!mutationCurrent(current, scheduleGenerations.current[schedule.id] ?? 0, abort)) return;
      const response = await fetch(`/api/applications/${applicationId}/schedules/${schedule.id}`, {
        method: "PUT",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: scheduleAttempts.current[schedule.id],
      });
      if (!mutationCurrent(current, scheduleGenerations.current[schedule.id] ?? 0, abort)) return;
      const data = await readJson(response);
      if (!mutationCurrent(current, scheduleGenerations.current[schedule.id] ?? 0, abort)) return;
      if (response.status === 409) {
        setConflict(true);
        throw new Error(mutationMessage(409, data, "일정을 저장하지 못했습니다. 작성 중인 내용은 유지됩니다."));
      }
      if (!response.ok) throw new Error(mutationMessage(response.status, data, "일정을 저장하지 못했습니다. 작성 중인 내용은 유지됩니다."));
      if (response.status !== 200 || !isActiveScheduleView(data, applicationId, schedule.id)
        || !scheduleEditResponseMatches(payload, data, applicationId, schedule.id)) {
        throw new Error("저장 응답을 확인하지 못했습니다. 작성 중인 내용은 유지되며 같은 내용으로 다시 시도해 주세요.");
      }
      scheduleAttempts.current[schedule.id] = null;
      setSchedules(currentItems => currentItems.map(item => item.id === data.id ? data : item));
      setScheduleDrafts(currentDrafts => ({ ...currentDrafts, [data.id]: draftFromSchedule(data) }));
      setScheduleRevisions(currentRevisions => ({ ...currentRevisions, [data.id]: data.revision }));
      setScheduleErrors(currentErrors => ({
        ...currentErrors,
        [schedule.id]: "일정을 저장했습니다. 일정 완료가 전형·전체 결과를 바꾸지 않습니다.",
      }));
    } catch (error) {
      if (!mutationCurrent(current, scheduleGenerations.current[schedule.id] ?? 0, abort)) return;
      setScheduleErrors(currentErrors => ({
        ...currentErrors,
        [schedule.id]: koreanError(error, "연결하지 못했습니다. 작성 중인 내용은 유지됩니다. 같은 내용으로 다시 시도해 주세요."),
      }));
    } finally {
      if (mutationCurrent(current, scheduleGenerations.current[schedule.id] ?? 0, abort)) {
        setScheduleBusy(flags => ({ ...flags, [schedule.id]: false }));
      }
    }
  }

  async function saveTask(task: TaskView, nextDraft?: TaskEditDraft) {
    if (!progress || taskBusy[task.id] || reloading || !taskWritable) return;
    if (!signedIn) {
      setTaskErrors(current => ({ ...current, [task.id]: "로그인 상태를 확인한 뒤 저장해 주세요. 작성 중인 내용은 유지됩니다." }));
      return;
    }
    const draft = nextDraft ?? taskDrafts[task.id] ?? draftFromTask(task);
    const revision = taskRevisions[task.id] ?? task.revision;
    const payload = taskEditPayload(revision, draft);
    if (!payload) {
      setTaskErrors(current => ({ ...current, [task.id]: "할 일 제목과 상태를 확인해 주세요. 작성 중인 내용은 유지됩니다." }));
      return;
    }
    const body = retryTaskEditBody(taskAttempts.current[task.id] ?? null, revision, draft);
    if (!body) return;
    taskAttempts.current[task.id] = body;
    const current = (taskGenerations.current[task.id] ?? 0) + 1;
    taskGenerations.current[task.id] = current;
    taskControllers.current[task.id]?.abort();
    const abort = new AbortController();
    taskControllers.current[task.id] = abort;
    setTaskBusy(flags => ({ ...flags, [task.id]: true }));
    setTaskErrors(currentErrors => ({ ...currentErrors, [task.id]: "할 일을 저장하는 중입니다." }));
    try {
      const csrf = await readCsrf(abort.signal);
      if (!mutationCurrent(current, taskGenerations.current[task.id] ?? 0, abort)) return;
      const response = await fetch(`/api/applications/${applicationId}/tasks/${task.id}`, {
        method: "PUT",
        signal: abort.signal,
        headers: { "Content-Type": "application/json", [csrf.headerName]: csrf.token },
        body: taskAttempts.current[task.id],
      });
      if (!mutationCurrent(current, taskGenerations.current[task.id] ?? 0, abort)) return;
      const data = await readJson(response);
      if (!mutationCurrent(current, taskGenerations.current[task.id] ?? 0, abort)) return;
      if (response.status === 409) {
        setConflict(true);
        throw new Error(mutationMessage(409, data, "할 일을 저장하지 못했습니다. 작성 중인 내용은 유지됩니다."));
      }
      if (!response.ok) throw new Error(mutationMessage(response.status, data, "할 일을 저장하지 못했습니다. 작성 중인 내용은 유지됩니다."));
      if (response.status !== 200 || !isActiveTaskView(data, applicationId, task.id)
        || !taskEditResponseMatches(payload, data, applicationId, task.id)) {
        throw new Error("저장 응답을 확인하지 못했습니다. 작성 중인 내용은 유지되며 같은 내용으로 다시 시도해 주세요.");
      }
      taskAttempts.current[task.id] = null;
      setTasks(currentItems => currentItems.map(item => item.id === data.id ? data : item));
      setTaskDrafts(currentDrafts => ({ ...currentDrafts, [data.id]: draftFromTask(data) }));
      setTaskRevisions(currentRevisions => ({ ...currentRevisions, [data.id]: data.revision }));
      setTaskErrors(currentErrors => ({
        ...currentErrors,
        [task.id]: "할 일을 저장했습니다. 할 일 완료가 전형·전체 결과를 바꾸지 않습니다.",
      }));
    } catch (error) {
      if (!mutationCurrent(current, taskGenerations.current[task.id] ?? 0, abort)) return;
      setTaskErrors(currentErrors => ({
        ...currentErrors,
        [task.id]: koreanError(error, "연결하지 못했습니다. 작성 중인 내용은 유지됩니다. 같은 내용으로 다시 시도해 주세요."),
      }));
    } finally {
      if (mutationCurrent(current, taskGenerations.current[task.id] ?? 0, abort)) {
        setTaskBusy(flags => ({ ...flags, [task.id]: false }));
      }
    }
  }

  async function hideSchedule(schedule: ScheduleView) {
    if (!progress || scheduleBusy[schedule.id] || reloading || !scheduleWritable) return;
    if (!window.confirm("이 일정을 목록에서 제거할까요? 기록은 숨긴 채로 보관됩니다.")) return;
    if (!signedIn) {
      setScheduleErrors(current => ({ ...current, [schedule.id]: "로그인 상태를 확인한 뒤 제거해 주세요. 작성 중인 내용은 유지됩니다." }));
      return;
    }
    const revision = String(scheduleRevisions[schedule.id] ?? schedule.revision);
    const current = (scheduleGenerations.current[schedule.id] ?? 0) + 1;
    scheduleGenerations.current[schedule.id] = current;
    scheduleControllers.current[schedule.id]?.abort();
    const abort = new AbortController();
    scheduleControllers.current[schedule.id] = abort;
    setScheduleBusy(flags => ({ ...flags, [schedule.id]: true }));
    setScheduleErrors(currentErrors => ({ ...currentErrors, [schedule.id]: "일정을 목록에서 제거하는 중입니다." }));
    try {
      const csrf = await readCsrf(abort.signal);
      if (!mutationCurrent(current, scheduleGenerations.current[schedule.id] ?? 0, abort)) return;
      const response = await fetch(`/api/applications/${applicationId}/schedules/${schedule.id}?revision=${revision}`, {
        method: "DELETE",
        signal: abort.signal,
        headers: { [csrf.headerName]: csrf.token },
      });
      if (!mutationCurrent(current, scheduleGenerations.current[schedule.id] ?? 0, abort)) return;
      if (response.status === 204) {
        setScheduleErrors(currentErrors => ({ ...currentErrors, [schedule.id]: "일정을 목록에서 제거했습니다." }));
        setReload(value => value + 1);
        return;
      }
      const data = await readJson(response);
      if (!mutationCurrent(current, scheduleGenerations.current[schedule.id] ?? 0, abort)) return;
      if (response.status === 409) setConflict(true);
      throw new Error(mutationMessage(response.status, data, "일정을 목록에서 제거하지 못했습니다. 작성 중인 내용은 유지됩니다."));
    } catch (error) {
      if (!mutationCurrent(current, scheduleGenerations.current[schedule.id] ?? 0, abort)) return;
      setScheduleErrors(currentErrors => ({
        ...currentErrors,
        [schedule.id]: koreanError(error, "연결하지 못했습니다. 작성 중인 내용은 유지됩니다. 다시 시도해 주세요."),
      }));
    } finally {
      if (mutationCurrent(current, scheduleGenerations.current[schedule.id] ?? 0, abort)) {
        setScheduleBusy(flags => ({ ...flags, [schedule.id]: false }));
      }
    }
  }

  async function hideTask(task: TaskView) {
    if (!progress || taskBusy[task.id] || reloading || !taskWritable) return;
    if (!window.confirm("이 할 일을 목록에서 제거할까요? 기록은 숨긴 채로 보관됩니다.")) return;
    if (!signedIn) {
      setTaskErrors(current => ({ ...current, [task.id]: "로그인 상태를 확인한 뒤 제거해 주세요. 작성 중인 내용은 유지됩니다." }));
      return;
    }
    const revision = String(taskRevisions[task.id] ?? task.revision);
    const current = (taskGenerations.current[task.id] ?? 0) + 1;
    taskGenerations.current[task.id] = current;
    taskControllers.current[task.id]?.abort();
    const abort = new AbortController();
    taskControllers.current[task.id] = abort;
    setTaskBusy(flags => ({ ...flags, [task.id]: true }));
    setTaskErrors(currentErrors => ({ ...currentErrors, [task.id]: "할 일을 목록에서 제거하는 중입니다." }));
    try {
      const csrf = await readCsrf(abort.signal);
      if (!mutationCurrent(current, taskGenerations.current[task.id] ?? 0, abort)) return;
      const response = await fetch(`/api/applications/${applicationId}/tasks/${task.id}?revision=${revision}`, {
        method: "DELETE",
        signal: abort.signal,
        headers: { [csrf.headerName]: csrf.token },
      });
      if (!mutationCurrent(current, taskGenerations.current[task.id] ?? 0, abort)) return;
      if (response.status === 204) {
        setTaskErrors(currentErrors => ({ ...currentErrors, [task.id]: "할 일을 목록에서 제거했습니다." }));
        setReload(value => value + 1);
        return;
      }
      const data = await readJson(response);
      if (!mutationCurrent(current, taskGenerations.current[task.id] ?? 0, abort)) return;
      if (response.status === 409) setConflict(true);
      throw new Error(mutationMessage(response.status, data, "할 일을 목록에서 제거하지 못했습니다. 작성 중인 내용은 유지됩니다."));
    } catch (error) {
      if (!mutationCurrent(current, taskGenerations.current[task.id] ?? 0, abort)) return;
      setTaskErrors(currentErrors => ({
        ...currentErrors,
        [task.id]: koreanError(error, "연결하지 못했습니다. 작성 중인 내용은 유지됩니다. 다시 시도해 주세요."),
      }));
    } finally {
      if (mutationCurrent(current, taskGenerations.current[task.id] ?? 0, abort)) {
        setTaskBusy(flags => ({ ...flags, [task.id]: false }));
      }
    }
  }

  const createStageOptions = stageOptionsForSchedule(stages, { stageId: null, stageTitle: null, stageHidden: false });

  return <>
    <section aria-label="로그인 상태">
      <p id="login-status" role="status">{authFailed ? "로그인 상태를 확인하지 못했습니다. 다시 확인해 주세요."
        : !login ? "로그인 상태를 확인하는 중입니다."
        : login.kind === "signed-in" ? `${login.displayName ?? "로그인 사용자"}님으로 로그인했습니다.`
        : login.googleConfigured ? "일정·할 일을 기록하려면 먼저 로그인해 주세요."
        : "Google 로그인은 아직 준비 중입니다."}</p>
      {authFailed && <button type="button" onClick={() => setAuthReload(value => value + 1)}>로그인 상태 다시 확인</button>}
      {login?.kind === "signed-out" && login.googleConfigured && <a href={loginUrl}>Google 계정으로 로그인</a>}
    </section>
    <p className="note">일정 시작 일시는 한국 시간(UTC+09:00)입니다. 초·소수 초가 있는 기존 일정은 분을 바꾸지 않으면 원래 시각을 유지합니다. 링크는 새 창으로만 열며 대상 주소에 접속해 확인하지 않습니다.</p>
    <p role="status">{parentMessage}</p>
    {parentFailed && <p className="nav-links">
      <button type="button" disabled={busy || reloading} onClick={requestReload}>다시 시도</button>
      <Link href={`/applications/${applicationId}`}>지원 상세</Link>
    </p>}
    {notFound && <p>휴지통에 있는 지원의 일정·할 일은 확인할 수 없습니다.</p>}
    {application && progress && <>
      <p>{application.companyName} · {application.postingTitle}</p>
      <p>현재 제출 상태: {progress.submissionStatus === "PREPARING" ? "준비 중" : "지원 완료"}</p>
      <p className="nav-links">
        <Link href={`/applications/${applicationId}`}>지원 공고 보기</Link>
        {application.submissionStatus === "SUBMITTED" && <Link href={`/applications/${applicationId}`}>실제 제출 서류 보기</Link>}
      </p>
      {progress.submissionStatus === "PREPARING" && <p className="note">
        준비 중인 지원은 일정을 조회만 할 수 있습니다. 할 일은 준비 중에도 기록할 수 있습니다. 지원 상세에서 지원 완료를 기록한 뒤 일정을 등록해 주세요.
      </p>}
      <p className="note">{stageLoadMessage}</p>
      {scheduleWritable && <form className="status-card" onSubmit={createSchedule} aria-label="일정 등록">
        <h2>일정 등록</h2>
        <p className="note">시작 일시는 한국 시간 분 단위입니다. 저장하지 못하면 작성 중인 내용이 유지됩니다.</p>
        <label htmlFor="create-schedule-stage">연결 전형</label>
        <select id="create-schedule-stage" value={scheduleCreateDraft.stageId} disabled={scheduleCreateBusy || reloading}
          onChange={event => changeScheduleCreateDraft({ ...scheduleCreateDraft, stageId: event.target.value })}>
          <option value="">연결 없음</option>
          {createStageOptions.map(option => <option key={option.id} value={option.id}>{option.title}</option>)}
        </select>
        <p><label htmlFor="create-schedule-title">일정 제목 (필수)</label>
          <input id="create-schedule-title" value={scheduleCreateDraft.title} maxLength={MAX_PLANNING_TITLE} disabled={scheduleCreateBusy || reloading}
            onChange={event => changeScheduleCreateDraft({ ...scheduleCreateDraft, title: event.target.value })} style={{ width: "100%" }} /></p>
        <p><label htmlFor="create-schedule-starts">시작 일시 (한국 시간, 예: 2026-12-21T18:00)</label>
          <input id="create-schedule-starts" value={scheduleCreateDraft.startsAtKst} disabled={scheduleCreateBusy || reloading}
            onChange={event => changeScheduleCreateDraft({ ...scheduleCreateDraft, startsAtKst: event.target.value })} style={{ width: "100%" }} /></p>
        <p><label htmlFor="create-schedule-location">장소</label>
          <input id="create-schedule-location" value={scheduleCreateDraft.location} maxLength={MAX_PLANNING_DETAIL} disabled={scheduleCreateBusy || reloading}
            onChange={event => changeScheduleCreateDraft({ ...scheduleCreateDraft, location: event.target.value })} style={{ width: "100%" }} /></p>
        <p><label htmlFor="create-schedule-join">접속 주소</label>
          <input id="create-schedule-join" value={scheduleCreateDraft.joinUrl} maxLength={MAX_PLANNING_DETAIL} disabled={scheduleCreateBusy || reloading}
            onChange={event => changeScheduleCreateDraft({ ...scheduleCreateDraft, joinUrl: event.target.value })} style={{ width: "100%" }} /></p>
        <p><label htmlFor="create-schedule-materials">준비물</label>
          <textarea id="create-schedule-materials" value={scheduleCreateDraft.materials} maxLength={MAX_PLANNING_DETAIL} disabled={scheduleCreateBusy || reloading}
            onChange={event => changeScheduleCreateDraft({ ...scheduleCreateDraft, materials: event.target.value })} style={{ width: "100%" }} /></p>
        <p><label htmlFor="create-schedule-notes">메모</label>
          <textarea id="create-schedule-notes" value={scheduleCreateDraft.notes} maxLength={MAX_PLANNING_NOTES} disabled={scheduleCreateBusy || reloading}
            onChange={event => changeScheduleCreateDraft({ ...scheduleCreateDraft, notes: event.target.value })} style={{ width: "100%" }} /></p>
        <label htmlFor="create-schedule-status">일정 상태</label>
        <select id="create-schedule-status" value={scheduleCreateDraft.status} disabled={scheduleCreateBusy || reloading}
          onChange={event => changeScheduleCreateDraft({ ...scheduleCreateDraft, status: event.target.value })}>
          {SCHEDULE_STATUSES.map(status => <option key={status} value={status}>{SCHEDULE_STATUS_LABELS[status]}</option>)}
        </select>
        {scheduleCreateRetry && <p className="note">이전 일정 등록이 끝나지 않았습니다. 다시 시도해 주세요.</p>}
        <p><button type="submit" disabled={scheduleCreateBusy || reloading || !signedIn}>
          {scheduleCreateBusy ? "등록 중" : scheduleCreateRetry ? "일정 다시 등록" : "일정 등록"}
        </button></p>
        <p role={scheduleCreateError.includes("유지") || scheduleCreateError.includes("확인") ? "alert" : "status"}>{scheduleCreateError}</p>
      </form>}
      <p role="status">{scheduleMessage}</p>
      {scheduleFailed && <p className="nav-links">
        <button type="button" disabled={busy || reloading} onClick={requestReload}>일정 다시 시도</button>
      </p>}
      {schedules.map(item => {
        const draft = scheduleDrafts[item.id] ?? draftFromSchedule(item);
        const options = stageOptionsForSchedule(stages, item);
        const itemBusy = Boolean(scheduleBusy[item.id]);
        return <article key={item.id} className="status-card">
          <h2>{item.title}</h2>
          <p>{formatKst(item.startsAt)} · {SCHEDULE_STATUS_LABELS[item.status]}</p>
          <p>{item.stageTitle ? `${item.stageTitle}${item.stageHidden ? " (숨긴 전형, 기존 연결 유지)" : ""}` : "연결 전형 없음"}</p>
          {item.location && <p style={{ whiteSpace: "pre-wrap" }}>장소: {item.location}</p>}
          {item.joinUrl && <p>접속: <SafeExternalLink href={item.joinUrl} /></p>}
          {item.materials && <p style={{ whiteSpace: "pre-wrap" }}>준비물: {item.materials}</p>}
          {item.notes && <p style={{ whiteSpace: "pre-wrap" }}>메모: {item.notes}</p>}
          {item.completedAt && <p className="note">완료 시각 {formatKst(item.completedAt)}</p>}
          {scheduleWritable ? <>
            <label htmlFor={`schedule-stage-${item.id}`}>연결 전형</label>
            <select id={`schedule-stage-${item.id}`} value={draft.stageId} disabled={itemBusy || reloading}
              onChange={event => changeScheduleDraft(item.id, { ...draft, stageId: event.target.value })}>
              <option value="">연결 없음</option>
              {options.map(option => <option key={option.id} value={option.id}>
                {option.hidden ? `${option.title} (숨김, 기존 연결)` : option.title}
              </option>)}
            </select>
            <p><label htmlFor={`schedule-title-${item.id}`}>일정 제목</label>
              <input id={`schedule-title-${item.id}`} value={draft.title} maxLength={MAX_PLANNING_TITLE} disabled={itemBusy || reloading}
                onChange={event => changeScheduleDraft(item.id, { ...draft, title: event.target.value })} style={{ width: "100%" }} /></p>
            <p><label htmlFor={`schedule-starts-${item.id}`}>시작 일시 (한국 시간)</label>
              <input id={`schedule-starts-${item.id}`} value={draft.startsAtKst} disabled={itemBusy || reloading}
                onChange={event => changeScheduleDraft(item.id, { ...draft, startsAtKst: event.target.value })} style={{ width: "100%" }} /></p>
            <p><label htmlFor={`schedule-location-${item.id}`}>장소</label>
              <input id={`schedule-location-${item.id}`} value={draft.location} maxLength={MAX_PLANNING_DETAIL} disabled={itemBusy || reloading}
                onChange={event => changeScheduleDraft(item.id, { ...draft, location: event.target.value })} style={{ width: "100%" }} /></p>
            <p><label htmlFor={`schedule-join-${item.id}`}>접속 주소</label>
              <input id={`schedule-join-${item.id}`} value={draft.joinUrl} maxLength={MAX_PLANNING_DETAIL} disabled={itemBusy || reloading}
                onChange={event => changeScheduleDraft(item.id, { ...draft, joinUrl: event.target.value })} style={{ width: "100%" }} /></p>
            <p><label htmlFor={`schedule-materials-${item.id}`}>준비물</label>
              <textarea id={`schedule-materials-${item.id}`} value={draft.materials} maxLength={MAX_PLANNING_DETAIL} disabled={itemBusy || reloading}
                onChange={event => changeScheduleDraft(item.id, { ...draft, materials: event.target.value })} style={{ width: "100%" }} /></p>
            <p><label htmlFor={`schedule-notes-${item.id}`}>메모</label>
              <textarea id={`schedule-notes-${item.id}`} value={draft.notes} maxLength={MAX_PLANNING_NOTES} disabled={itemBusy || reloading}
                onChange={event => changeScheduleDraft(item.id, { ...draft, notes: event.target.value })} style={{ width: "100%" }} /></p>
            <label htmlFor={`schedule-status-${item.id}`}>일정 상태</label>
            <select id={`schedule-status-${item.id}`} value={draft.status} disabled={itemBusy || reloading}
              onChange={event => changeScheduleDraft(item.id, { ...draft, status: event.target.value })}>
              {SCHEDULE_STATUSES.map(status => <option key={status} value={status}>{SCHEDULE_STATUS_LABELS[status]}</option>)}
            </select>
            <p className="nav-links">
              <button type="button" disabled={itemBusy || reloading || !signedIn} onClick={() => { void saveSchedule(item); }}>
                {itemBusy ? "저장 중" : "일정 저장"}
              </button>
              <button type="button" disabled={itemBusy || reloading || !signedIn} onClick={() => { void hideSchedule(item); }}>
                일정 제거
              </button>
            </p>
          </> : <p className="note">준비 중에는 일정 내용을 바꿀 수 없습니다.</p>}
          <p role={scheduleErrors[item.id]?.includes("유지") ? "alert" : "status"}>{scheduleErrors[item.id] ?? ""}</p>
        </article>;
      })}
      <nav aria-label="일정 페이지" className="nav-links">
        {query.schedulePage > 0
          ? <Link href={planningHref(applicationId, withSchedulePage(query, query.schedulePage - 1))} onClick={guardNavigation}>이전 일정</Link>
          : <span>이전 일정</span>}
        <span>일정 {query.schedulePage + 1} 페이지</span>
        {query.schedulePage + 1 < scheduleTotalPages
          ? <Link href={planningHref(applicationId, withSchedulePage(query, query.schedulePage + 1))} onClick={guardNavigation}>다음 일정</Link>
          : <span>다음 일정</span>}
      </nav>
      {taskWritable && <form className="status-card" onSubmit={createTask} aria-label="할 일 등록">
        <h2>할 일 등록</h2>
        <p className="note">준비 중과 지원 완료 모두 할 일을 기록할 수 있습니다. 저장하지 못하면 작성 중인 내용이 유지됩니다.</p>
        <p><label htmlFor="create-task-title">할 일 제목 (필수)</label>
          <input id="create-task-title" value={taskCreateDraft.title} maxLength={MAX_PLANNING_TITLE} disabled={taskCreateBusy || reloading}
            onChange={event => changeTaskCreateDraft({ ...taskCreateDraft, title: event.target.value })} style={{ width: "100%" }} /></p>
        <p><label htmlFor="create-task-link">확인 링크</label>
          <input id="create-task-link" value={taskCreateDraft.linkUrl} maxLength={MAX_PLANNING_DETAIL} disabled={taskCreateBusy || reloading}
            onChange={event => changeTaskCreateDraft({ ...taskCreateDraft, linkUrl: event.target.value })} style={{ width: "100%" }} /></p>
        <p><label htmlFor="create-task-notes">메모</label>
          <textarea id="create-task-notes" value={taskCreateDraft.notes} maxLength={MAX_PLANNING_NOTES} disabled={taskCreateBusy || reloading}
            onChange={event => changeTaskCreateDraft({ ...taskCreateDraft, notes: event.target.value })} style={{ width: "100%" }} /></p>
        <label htmlFor="create-task-status">할 일 상태</label>
        <select id="create-task-status" value={taskCreateDraft.status} disabled={taskCreateBusy || reloading}
          onChange={event => changeTaskCreateDraft({ ...taskCreateDraft, status: event.target.value })}>
          {TASK_STATUSES.map(status => <option key={status} value={status}>{TASK_STATUS_LABELS[status]}</option>)}
        </select>
        {taskCreateRetry && <p className="note">이전 할 일 등록이 끝나지 않았습니다. 다시 시도해 주세요.</p>}
        <p><button type="submit" disabled={taskCreateBusy || reloading || !signedIn}>
          {taskCreateBusy ? "등록 중" : taskCreateRetry ? "할 일 다시 등록" : "할 일 등록"}
        </button></p>
        <p role={taskCreateError.includes("유지") || taskCreateError.includes("확인") ? "alert" : "status"}>{taskCreateError}</p>
      </form>}
      <p role="status">{taskMessage}</p>
      {taskFailed && <p className="nav-links">
        <button type="button" disabled={busy || reloading} onClick={requestReload}>할 일 다시 시도</button>
      </p>}
      {tasks.map(item => {
        const draft = taskDrafts[item.id] ?? draftFromTask(item);
        const itemBusy = Boolean(taskBusy[item.id]);
        return <article key={item.id} className="status-card">
          <h2>{item.title}</h2>
          <p>{TASK_STATUS_LABELS[item.status]}</p>
          {item.linkUrl && <p>확인 링크: <SafeExternalLink href={item.linkUrl} /></p>}
          {item.notes && <p style={{ whiteSpace: "pre-wrap" }}>메모: {item.notes}</p>}
          {item.completedAt && <p className="note">완료 시각 {formatKst(item.completedAt)}</p>}
          {taskWritable ? <>
            <p><label htmlFor={`task-title-${item.id}`}>할 일 제목</label>
              <input id={`task-title-${item.id}`} value={draft.title} maxLength={MAX_PLANNING_TITLE} disabled={itemBusy || reloading}
                onChange={event => changeTaskDraft(item.id, { ...draft, title: event.target.value })} style={{ width: "100%" }} /></p>
            <p><label htmlFor={`task-link-${item.id}`}>확인 링크</label>
              <input id={`task-link-${item.id}`} value={draft.linkUrl} maxLength={MAX_PLANNING_DETAIL} disabled={itemBusy || reloading}
                onChange={event => changeTaskDraft(item.id, { ...draft, linkUrl: event.target.value })} style={{ width: "100%" }} /></p>
            <p><label htmlFor={`task-notes-${item.id}`}>메모</label>
              <textarea id={`task-notes-${item.id}`} value={draft.notes} maxLength={MAX_PLANNING_NOTES} disabled={itemBusy || reloading}
                onChange={event => changeTaskDraft(item.id, { ...draft, notes: event.target.value })} style={{ width: "100%" }} /></p>
            <label htmlFor={`task-status-${item.id}`}>할 일 상태</label>
            <select id={`task-status-${item.id}`} value={draft.status} disabled={itemBusy || reloading}
              onChange={event => changeTaskDraft(item.id, { ...draft, status: event.target.value })}>
              {TASK_STATUSES.map(status => <option key={status} value={status}>{TASK_STATUS_LABELS[status]}</option>)}
            </select>
            <p className="nav-links">
              <button type="button" disabled={itemBusy || reloading || !signedIn} onClick={() => { void saveTask(item); }}>
                {itemBusy ? "저장 중" : "할 일 저장"}
              </button>
              <button type="button" disabled={itemBusy || reloading || !signedIn}
                onClick={() => { void saveTask(item, { ...draft, status: "COMPLETED" }); }}>완료</button>
              <button type="button" disabled={itemBusy || reloading || !signedIn}
                onClick={() => { void saveTask(item, { ...draft, status: "OPEN" }); }}>다시 열기</button>
              <button type="button" disabled={itemBusy || reloading || !signedIn} onClick={() => { void hideTask(item); }}>
                할 일 제거
              </button>
            </p>
          </> : null}
          <p role={taskErrors[item.id]?.includes("유지") ? "alert" : "status"}>{taskErrors[item.id] ?? ""}</p>
        </article>;
      })}
      <nav aria-label="할 일 페이지" className="nav-links">
        {query.taskPage > 0
          ? <Link href={planningHref(applicationId, withTaskPage(query, query.taskPage - 1))} onClick={guardNavigation}>이전 할 일</Link>
          : <span>이전 할 일</span>}
        <span>할 일 {query.taskPage + 1} 페이지</span>
        {query.taskPage + 1 < taskTotalPages
          ? <Link href={planningHref(applicationId, withTaskPage(query, query.taskPage + 1))} onClick={guardNavigation}>다음 할 일</Link>
          : <span>다음 할 일</span>}
      </nav>
      {conflict && <p className="nav-links">
        <button type="button" disabled={busy || reloading} onClick={requestReload}>최신 내용 다시 확인</button>
        <button type="button" disabled={busy} onClick={() => { setConflict(false); }}>취소</button>
      </p>}
      <p className="nav-links">
        <button type="button" disabled={busy || reloading} onClick={requestReload}>최신 내용 다시 확인</button>
      </p>
    </>}
  </>;
}

export function InvalidPlanningList({ applicationId }: { applicationId: string }) {
  return <>
    <p role="alert">주소의 조회 조건을 확인할 수 없습니다.</p>
    <p><Link href={`/applications/${applicationId}/planning`}>기본 일정·할 일 목록으로 돌아가기</Link></p>
  </>;
}
