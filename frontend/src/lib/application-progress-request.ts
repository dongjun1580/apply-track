import { isUuid } from "./application-response.ts";
import { isSafeRevision, stripField } from "./application-edit-request.ts";
import {
  isOverallStatus, isStageKind, isStageResult, MAX_STAGE_TITLE,
  type OverallStatus, type StageKind, type StageResult,
} from "./application-progress-response.ts";

export type StageCreateDraft = {
  kind: string;
  title: string;
  result: string;
};

export type StageEditDraft = {
  kind: string;
  title: string;
  result: string;
};

export type StageCreateRequest = {
  requestId: string;
  kind: StageKind;
  title: string;
  result: StageResult;
};

export type StageEditRequest = {
  revision: number;
  kind: StageKind;
  title: string;
  result: StageResult;
};

export type ProgressEditRequest = {
  revision: number;
  overallStatus: OverallStatus;
};

export function normalizeStageTitle(value: string): string | null {
  const stripped = stripField(value);
  if (stripped.length < 1 || stripped.length > MAX_STAGE_TITLE) return null;
  return stripped;
}

export function stageCreatePayload(requestId: string, draft: StageCreateDraft): StageCreateRequest | null {
  if (!isUuid(requestId) || !isStageKind(draft.kind) || !isStageResult(draft.result)) return null;
  const title = normalizeStageTitle(draft.title);
  if (!title) return null;
  return { requestId, kind: draft.kind, title, result: draft.result };
}

export function stageEditPayload(revision: number, draft: StageEditDraft): StageEditRequest | null {
  if (!isSafeRevision(revision) || !isStageKind(draft.kind) || !isStageResult(draft.result)) return null;
  const title = normalizeStageTitle(draft.title);
  if (!title) return null;
  return { revision, kind: draft.kind, title, result: draft.result };
}

export function progressEditPayload(revision: number, overallStatus: string): ProgressEditRequest | null {
  if (!isSafeRevision(revision) || !isOverallStatus(overallStatus)) return null;
  return { revision, overallStatus };
}

export function isStageCreateRequest(value: unknown): value is StageCreateRequest {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (typeof item.requestId !== "string" || typeof item.kind !== "string"
    || typeof item.title !== "string" || typeof item.result !== "string") {
    return false;
  }
  const payload = stageCreatePayload(item.requestId, {
    kind: item.kind, title: item.title, result: item.result,
  });
  return payload !== null
    && payload.requestId === item.requestId
    && payload.kind === item.kind
    && payload.title === item.title
    && payload.result === item.result;
}

export function isStageEditRequest(value: unknown): value is StageEditRequest {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (!isSafeRevision(item.revision) || typeof item.kind !== "string"
    || typeof item.title !== "string" || typeof item.result !== "string") {
    return false;
  }
  const payload = stageEditPayload(item.revision, {
    kind: item.kind, title: item.title, result: item.result,
  });
  return payload !== null
    && payload.revision === item.revision
    && payload.kind === item.kind
    && payload.title === item.title
    && payload.result === item.result;
}

export function isProgressEditRequest(value: unknown): value is ProgressEditRequest {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (!isSafeRevision(item.revision) || typeof item.overallStatus !== "string") return false;
  const payload = progressEditPayload(item.revision, item.overallStatus);
  return payload !== null
    && payload.revision === item.revision
    && payload.overallStatus === item.overallStatus;
}

export function stageEditResponseMatches(
  request: StageEditRequest,
  view: { id: string; applicationId: string; kind: string; title: string; result: string; hiddenAt: string | null },
  applicationId: string,
  stageId: string,
): boolean {
  return view.id === stageId
    && view.applicationId === applicationId
    && view.kind === request.kind
    && view.title === request.title
    && view.result === request.result
    && view.hiddenAt === null;
}

export function progressEditResponseMatches(
  request: ProgressEditRequest,
  view: { applicationId: string; overallStatus: string },
  applicationId: string,
): boolean {
  return view.applicationId === applicationId && view.overallStatus === request.overallStatus;
}

export function sameStageCreateContent(left: StageCreateRequest, right: StageCreateDraft): boolean {
  const normalized = stageCreatePayload(left.requestId, right);
  return normalized !== null
    && normalized.kind === left.kind
    && normalized.title === left.title
    && normalized.result === left.result;
}
