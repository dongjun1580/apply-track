import {
  sameStageCreateContent, stageCreatePayload, stageEditPayload,
  type StageCreateDraft, type StageCreateRequest, type StageEditDraft,
} from "./application-progress-request.ts";
import {
  isOverallStatus, type OverallStatus, type ProgressView, type StageView,
} from "./application-progress-response.ts";

export type StageCreateAttempt = StageCreateRequest;

export const EMPTY_STAGE_CREATE_DRAFT: StageCreateDraft = {
  kind: "DOCUMENT",
  title: "",
  result: "UNKNOWN",
};

export function progressWritesAllowed(submissionStatus: unknown): boolean {
  return submissionStatus === "SUBMITTED";
}

export function isExplicitOverallReopen(current: OverallStatus, next: string): boolean {
  return current !== "IN_PROGRESS" && next === "IN_PROGRESS";
}

export function draftFromStage(view: StageView): StageEditDraft {
  return { kind: view.kind, title: view.title, result: view.result };
}

export function isStageDraftDirty(draft: StageEditDraft, saved: StageView): boolean {
  const payload = stageEditPayload(saved.revision, draft);
  if (!payload) return true;
  return payload.kind !== saved.kind || payload.title !== saved.title || payload.result !== saved.result;
}

export function isOverallDraftDirty(overallStatus: string, saved: ProgressView): boolean {
  return overallStatus !== saved.overallStatus;
}

export function isCreateDraftDirty(draft: StageCreateDraft): boolean {
  return draft.kind !== EMPTY_STAGE_CREATE_DRAFT.kind
    || draft.title !== EMPTY_STAGE_CREATE_DRAFT.title
    || draft.result !== EMPTY_STAGE_CREATE_DRAFT.result;
}

export function hasUnsavedProgressInput(options: {
  overallDirty: boolean;
  createDirty: boolean;
  stageDirty: boolean;
}): boolean {
  return options.overallDirty || options.createDirty || options.stageDirty;
}

export function confirmDiscardUnsavedProgress(dirty: boolean, confirm: (message: string) => boolean): boolean {
  if (!dirty) return true;
  return confirm("저장하지 않은 전형·결과 입력이 있습니다. 작성 중인 내용을 버리고 최신 내용을 불러올까요?");
}

export function shouldApplyProgressFetch(options: {
  dirty: boolean;
  explicitReload: boolean;
  mutationRefresh?: boolean;
  generation: number;
  currentGeneration: number;
  aborted: boolean;
}): boolean {
  if (options.aborted || options.generation !== options.currentGeneration) return false;
  if (options.dirty && !options.explicitReload && !options.mutationRefresh) return false;
  return true;
}

export function mergeLoadedStagesPreservingDrafts(
  items: StageView[],
  previousDrafts: Record<string, StageEditDraft>,
  previousRevisions: Record<string, number>,
  previousItems: StageView[],
): {
  items: StageView[];
  drafts: Record<string, StageEditDraft>;
  revisions: Record<string, number>;
} {
  const loaded = applyLoadedStages(items);
  const previousById = new Map(previousItems.map(item => [item.id, item]));
  for (const item of items) {
    const previous = previousById.get(item.id);
    const draft = previousDrafts[item.id];
    if (previous && draft && isStageDraftDirty(draft, previous)) {
      loaded.drafts[item.id] = draft;
      loaded.revisions[item.id] = previousRevisions[item.id] ?? previous.revision;
    }
  }
  return loaded;
}

export function shouldClearProgressOnLoad(hasView: boolean, identityChanged: boolean): boolean {
  return identityChanged || !hasView;
}

export function nextStageCreateAttempt(
  previous: StageCreateAttempt | null,
  draft: StageCreateDraft,
  createId: () => string,
): StageCreateAttempt | null {
  const requestId = previous && sameStageCreateContent(previous, draft) ? previous.requestId : createId();
  return stageCreatePayload(requestId, draft);
}

export function stageCreateStateAfterProgressLoad(options: {
  applicationChanged: boolean;
  preserveOtherDrafts: boolean;
  attempt: StageCreateAttempt | null;
  draft: StageCreateDraft;
  retry: boolean;
}): {
  attempt: StageCreateAttempt | null;
  draft: StageCreateDraft;
  retry: boolean;
} {
  if (options.applicationChanged) {
    return { attempt: null, draft: EMPTY_STAGE_CREATE_DRAFT, retry: false };
  }
  if (options.attempt) {
    return { attempt: options.attempt, draft: options.draft, retry: true };
  }
  if (options.preserveOtherDrafts) {
    return { attempt: null, draft: options.draft, retry: options.retry };
  }
  return { attempt: null, draft: EMPTY_STAGE_CREATE_DRAFT, retry: false };
}

export function isConfirmedStageCreateFailure(status: number, code: unknown): boolean {
  if (status === 400 || status === 404) return true;
  if (status === 409 && (code === "REQUEST_CONFLICT" || code === "APPLICATION_NOT_SUBMITTED")) return true;
  return false;
}

export function nextProgressEditBody(previous: string | null, body: string): string {
  return previous === body ? previous : body;
}

export function retryProgressEditBody(
  previous: string | null,
  revision: number,
  overallStatus: string,
): string | null {
  if (!isOverallStatus(overallStatus)) return null;
  const body = JSON.stringify({ revision, overallStatus });
  return nextProgressEditBody(previous, body);
}

export function retryStageEditBody(
  previous: string | null,
  revision: number,
  draft: StageEditDraft,
): string | null {
  const payload = stageEditPayload(revision, draft);
  if (!payload) return null;
  return nextProgressEditBody(previous, JSON.stringify(payload));
}

export function applyLoadedProgress(view: ProgressView): {
  view: ProgressView;
  overallStatus: OverallStatus;
  revision: number;
} {
  return { view, overallStatus: view.overallStatus, revision: view.revision };
}

export function applyLoadedStages(items: StageView[]): {
  items: StageView[];
  drafts: Record<string, StageEditDraft>;
  revisions: Record<string, number>;
} {
  const drafts: Record<string, StageEditDraft> = {};
  const revisions: Record<string, number> = {};
  for (const item of items) {
    drafts[item.id] = draftFromStage(item);
    revisions[item.id] = item.revision;
  }
  return { items, drafts, revisions };
}

export function createReplayNotice(view: StageView): string {
  if (view.hiddenAt !== null) return "이미 제거된 전형입니다. 같은 요청으로 다시 등록하지 않습니다.";
  return "전형을 등록했습니다.";
}
