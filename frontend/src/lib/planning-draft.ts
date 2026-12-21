import {
  sameScheduleCreateContent, sameTaskCreateContent, scheduleCreatePayload, scheduleEditPayload,
  taskCreatePayload, taskEditPayload, kstMinuteFromStartsAt,
  type ScheduleCreateDraft, type ScheduleCreateRequest, type ScheduleEditDraft,
  type TaskCreateDraft, type TaskCreateRequest, type TaskEditDraft,
} from "./planning-request.ts";
import { sameDateTimeInstant } from "./application-edit-request.ts";
import type { ScheduleView, TaskView } from "./planning-response.ts";
import type { StageView } from "./application-progress-response.ts";

export type ScheduleCreateAttempt = ScheduleCreateRequest;
export type TaskCreateAttempt = TaskCreateRequest;

export const EMPTY_SCHEDULE_CREATE_DRAFT: ScheduleCreateDraft = {
  stageId: "",
  title: "",
  startsAtKst: "",
  location: "",
  joinUrl: "",
  materials: "",
  notes: "",
  status: "PLANNED",
};

export const EMPTY_TASK_CREATE_DRAFT: TaskCreateDraft = {
  title: "",
  linkUrl: "",
  notes: "",
  status: "OPEN",
};

export const STAGE_DROPDOWN_PAGE_SIZE = 100;

export function scheduleWritesAllowed(submissionStatus: unknown): boolean {
  return submissionStatus === "SUBMITTED";
}

export function taskWritesAllowed(submissionStatus: unknown): boolean {
  return submissionStatus === "PREPARING" || submissionStatus === "SUBMITTED";
}

export function draftFromSchedule(view: ScheduleView): ScheduleEditDraft {
  return {
    stageId: view.stageId ?? "",
    title: view.title,
    startsAtKst: kstMinuteFromStartsAt(view.startsAt) ?? "",
    originalStartsAt: view.startsAt,
    location: view.location,
    joinUrl: view.joinUrl,
    materials: view.materials,
    notes: view.notes,
    status: view.status,
  };
}

export function draftFromTask(view: TaskView): TaskEditDraft {
  return {
    title: view.title,
    linkUrl: view.linkUrl,
    notes: view.notes,
    status: view.status,
  };
}

export function isScheduleDraftDirty(draft: ScheduleEditDraft, saved: ScheduleView): boolean {
  const payload = scheduleEditPayload(saved.revision, draft);
  if (!payload) return true;
  return payload.stageId !== saved.stageId
    || payload.title !== saved.title
    || !sameDateTimeInstant(payload.startsAt, saved.startsAt)
    || payload.location !== saved.location
    || payload.joinUrl !== saved.joinUrl
    || payload.materials !== saved.materials
    || payload.notes !== saved.notes
    || payload.status !== saved.status;
}

export function isTaskDraftDirty(draft: TaskEditDraft, saved: TaskView): boolean {
  const payload = taskEditPayload(saved.revision, draft);
  if (!payload) return true;
  return payload.title !== saved.title
    || payload.linkUrl !== saved.linkUrl
    || payload.notes !== saved.notes
    || payload.status !== saved.status;
}

export function isScheduleCreateDraftDirty(draft: ScheduleCreateDraft): boolean {
  return draft.stageId !== EMPTY_SCHEDULE_CREATE_DRAFT.stageId
    || draft.title !== EMPTY_SCHEDULE_CREATE_DRAFT.title
    || draft.startsAtKst !== EMPTY_SCHEDULE_CREATE_DRAFT.startsAtKst
    || draft.location !== EMPTY_SCHEDULE_CREATE_DRAFT.location
    || draft.joinUrl !== EMPTY_SCHEDULE_CREATE_DRAFT.joinUrl
    || draft.materials !== EMPTY_SCHEDULE_CREATE_DRAFT.materials
    || draft.notes !== EMPTY_SCHEDULE_CREATE_DRAFT.notes
    || draft.status !== EMPTY_SCHEDULE_CREATE_DRAFT.status;
}

export function isTaskCreateDraftDirty(draft: TaskCreateDraft): boolean {
  return draft.title !== EMPTY_TASK_CREATE_DRAFT.title
    || draft.linkUrl !== EMPTY_TASK_CREATE_DRAFT.linkUrl
    || draft.notes !== EMPTY_TASK_CREATE_DRAFT.notes
    || draft.status !== EMPTY_TASK_CREATE_DRAFT.status;
}

export function hasUnsavedPlanningInput(options: {
  scheduleCreateDirty: boolean;
  taskCreateDirty: boolean;
  scheduleDirty: boolean;
  taskDirty: boolean;
}): boolean {
  return options.scheduleCreateDirty || options.taskCreateDirty || options.scheduleDirty || options.taskDirty;
}

export function confirmDiscardUnsavedPlanning(dirty: boolean, confirm: (message: string) => boolean): boolean {
  if (!dirty) return true;
  return confirm("저장하지 않은 일정·할 일 입력이 있습니다. 작성 중인 내용을 버리고 최신 내용을 불러올까요?");
}

export function shouldApplyPlanningFetch(options: {
  generation: number;
  currentGeneration: number;
  aborted: boolean;
}): boolean {
  return !options.aborted && options.generation === options.currentGeneration;
}

export function invalidateInflightItemGenerations(
  generations: Record<string, number>,
  inflightIds: string[],
): Record<string, number> {
  const next = { ...generations };
  for (const id of inflightIds) {
    next[id] = (next[id] ?? 0) + 1;
  }
  return next;
}

export function shouldClearPlanningOnLoad(hasView: boolean, identityChanged: boolean): boolean {
  return identityChanged || !hasView;
}

export function mergeLoadedSchedulesPreservingDrafts(
  items: ScheduleView[],
  previousDrafts: Record<string, ScheduleEditDraft>,
  previousRevisions: Record<string, number>,
  previousItems: ScheduleView[],
): {
  items: ScheduleView[];
  drafts: Record<string, ScheduleEditDraft>;
  revisions: Record<string, number>;
} {
  const loaded = applyLoadedSchedules(items);
  const previousById = new Map(previousItems.map(item => [item.id, item]));
  for (const item of items) {
    const previous = previousById.get(item.id);
    const draft = previousDrafts[item.id];
    if (previous && draft && isScheduleDraftDirty(draft, previous)) {
      loaded.drafts[item.id] = draft;
      loaded.revisions[item.id] = previousRevisions[item.id] ?? previous.revision;
    }
  }
  return loaded;
}

export function mergeLoadedTasksPreservingDrafts(
  items: TaskView[],
  previousDrafts: Record<string, TaskEditDraft>,
  previousRevisions: Record<string, number>,
  previousItems: TaskView[],
): {
  items: TaskView[];
  drafts: Record<string, TaskEditDraft>;
  revisions: Record<string, number>;
} {
  const loaded = applyLoadedTasks(items);
  const previousById = new Map(previousItems.map(item => [item.id, item]));
  for (const item of items) {
    const previous = previousById.get(item.id);
    const draft = previousDrafts[item.id];
    if (previous && draft && isTaskDraftDirty(draft, previous)) {
      loaded.drafts[item.id] = draft;
      loaded.revisions[item.id] = previousRevisions[item.id] ?? previous.revision;
    }
  }
  return loaded;
}

export function nextScheduleCreateAttempt(
  previous: ScheduleCreateAttempt | null,
  draft: ScheduleCreateDraft,
  createId: () => string,
): ScheduleCreateAttempt | null {
  const requestId = previous && sameScheduleCreateContent(previous, draft) ? previous.requestId : createId();
  return scheduleCreatePayload(requestId, draft);
}

export function nextTaskCreateAttempt(
  previous: TaskCreateAttempt | null,
  draft: TaskCreateDraft,
  createId: () => string,
): TaskCreateAttempt | null {
  const requestId = previous && sameTaskCreateContent(previous, draft) ? previous.requestId : createId();
  return taskCreatePayload(requestId, draft);
}

export function scheduleCreateStateAfterLoad(options: {
  applicationChanged: boolean;
  discardDrafts: boolean;
  attempt: ScheduleCreateAttempt | null;
  draft: ScheduleCreateDraft;
  retry: boolean;
}): {
  attempt: ScheduleCreateAttempt | null;
  draft: ScheduleCreateDraft;
  retry: boolean;
} {
  if (options.applicationChanged) {
    return { attempt: null, draft: EMPTY_SCHEDULE_CREATE_DRAFT, retry: false };
  }
  if (options.attempt) {
    return { attempt: options.attempt, draft: options.draft, retry: true };
  }
  if (options.discardDrafts) {
    return { attempt: null, draft: EMPTY_SCHEDULE_CREATE_DRAFT, retry: false };
  }
  return { attempt: null, draft: options.draft, retry: options.retry };
}

export function taskCreateStateAfterLoad(options: {
  applicationChanged: boolean;
  discardDrafts: boolean;
  attempt: TaskCreateAttempt | null;
  draft: TaskCreateDraft;
  retry: boolean;
}): {
  attempt: TaskCreateAttempt | null;
  draft: TaskCreateDraft;
  retry: boolean;
} {
  if (options.applicationChanged) {
    return { attempt: null, draft: EMPTY_TASK_CREATE_DRAFT, retry: false };
  }
  if (options.attempt) {
    return { attempt: options.attempt, draft: options.draft, retry: true };
  }
  if (options.discardDrafts) {
    return { attempt: null, draft: EMPTY_TASK_CREATE_DRAFT, retry: false };
  }
  return { attempt: null, draft: options.draft, retry: options.retry };
}

export function scheduleListStateAfterLoad(options: {
  failed: boolean;
  explicitReload: boolean;
  previousItems: ScheduleView[];
  previousDrafts: Record<string, ScheduleEditDraft>;
  previousRevisions: Record<string, number>;
  loadedItems: ScheduleView[];
}): {
  items: ScheduleView[];
  drafts: Record<string, ScheduleEditDraft>;
  revisions: Record<string, number>;
} {
  if (options.failed) {
    return {
      items: options.previousItems,
      drafts: options.previousDrafts,
      revisions: options.previousRevisions,
    };
  }
  if (options.explicitReload) return applyLoadedSchedules(options.loadedItems);
  return mergeLoadedSchedulesPreservingDrafts(
    options.loadedItems, options.previousDrafts, options.previousRevisions, options.previousItems,
  );
}

export function taskListStateAfterLoad(options: {
  failed: boolean;
  explicitReload: boolean;
  previousItems: TaskView[];
  previousDrafts: Record<string, TaskEditDraft>;
  previousRevisions: Record<string, number>;
  loadedItems: TaskView[];
}): {
  items: TaskView[];
  drafts: Record<string, TaskEditDraft>;
  revisions: Record<string, number>;
} {
  if (options.failed) {
    return {
      items: options.previousItems,
      drafts: options.previousDrafts,
      revisions: options.previousRevisions,
    };
  }
  if (options.explicitReload) return applyLoadedTasks(options.loadedItems);
  return mergeLoadedTasksPreservingDrafts(
    options.loadedItems, options.previousDrafts, options.previousRevisions, options.previousItems,
  );
}

export function isConfirmedScheduleCreateFailure(status: number, code: unknown): boolean {
  if (status === 400 || status === 404) return true;
  if (status === 409 && (code === "REQUEST_CONFLICT" || code === "APPLICATION_NOT_SUBMITTED")) return true;
  return false;
}

export function isConfirmedTaskCreateFailure(status: number, code: unknown): boolean {
  if (status === 400 || status === 404) return true;
  if (status === 409 && code === "REQUEST_CONFLICT") return true;
  return false;
}

export function nextPlanningEditBody(previous: string | null, body: string): string {
  return previous === body ? previous : body;
}

export function retryScheduleEditBody(
  previous: string | null,
  revision: number,
  draft: ScheduleEditDraft,
): string | null {
  const payload = scheduleEditPayload(revision, draft);
  if (!payload) return null;
  return nextPlanningEditBody(previous, JSON.stringify(payload));
}

export function retryTaskEditBody(
  previous: string | null,
  revision: number,
  draft: TaskEditDraft,
): string | null {
  const payload = taskEditPayload(revision, draft);
  if (!payload) return null;
  return nextPlanningEditBody(previous, JSON.stringify(payload));
}

export function applyLoadedSchedules(items: ScheduleView[]): {
  items: ScheduleView[];
  drafts: Record<string, ScheduleEditDraft>;
  revisions: Record<string, number>;
} {
  const drafts: Record<string, ScheduleEditDraft> = {};
  const revisions: Record<string, number> = {};
  for (const item of items) {
    drafts[item.id] = draftFromSchedule(item);
    revisions[item.id] = item.revision;
  }
  return { items, drafts, revisions };
}

export function applyLoadedTasks(items: TaskView[]): {
  items: TaskView[];
  drafts: Record<string, TaskEditDraft>;
  revisions: Record<string, number>;
} {
  const drafts: Record<string, TaskEditDraft> = {};
  const revisions: Record<string, number> = {};
  for (const item of items) {
    drafts[item.id] = draftFromTask(item);
    revisions[item.id] = item.revision;
  }
  return { items, drafts, revisions };
}

export function createScheduleReplayNotice(view: ScheduleView): string {
  if (view.hiddenAt !== null) return "이미 목록에서 제거된 일정입니다.";
  return "일정을 등록했습니다.";
}

export function createTaskReplayNotice(view: TaskView): string {
  if (view.hiddenAt !== null) return "이미 목록에서 제거된 할 일입니다.";
  return "할 일을 등록했습니다.";
}

export type StageOption = {
  id: string;
  title: string;
  hidden: boolean;
};

export function stageOptionsForSchedule(
  stages: StageView[],
  current: { stageId: string | null; stageTitle: string | null; stageHidden: boolean },
): StageOption[] {
  const options: StageOption[] = stages
    .filter(stage => stage.hiddenAt === null)
    .map(stage => ({ id: stage.id, title: stage.title, hidden: false }));
  if (current.stageId && current.stageHidden && current.stageTitle
    && !options.some(option => option.id === current.stageId)) {
    options.unshift({ id: current.stageId, title: current.stageTitle, hidden: true });
  }
  return options;
}

export function shouldLoadNextStagePage(page: number, totalPages: number): boolean {
  return Number.isSafeInteger(page) && Number.isSafeInteger(totalPages) && page + 1 < totalPages;
}

export function parentPlanningStateMatches(
  application: { id: string; submissionStatus: string },
  progress: { applicationId: string; submissionStatus: string },
  applicationId: string,
): boolean {
  return application.id === applicationId
    && progress.applicationId === applicationId
    && application.submissionStatus === progress.submissionStatus;
}
