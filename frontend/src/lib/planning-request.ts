import { isUuid } from "./application-response.ts";
import {
  isSafeRevision, parseIsoDateTime, sameDateTimeInstant, stripField,
} from "./application-edit-request.ts";
import {
  isPlanningDateTime, isScheduleStatus, isTaskStatus, MAX_PLANNING_DETAIL, MAX_PLANNING_NOTES,
  MAX_PLANNING_TITLE, SCHEDULE_TIME_ZONE, type ScheduleStatus, type ScheduleView, type TaskStatus,
  type TaskView,
} from "./planning-response.ts";

export type ScheduleCreateDraft = {
  stageId: string;
  title: string;
  startsAtKst: string;
  location: string;
  joinUrl: string;
  materials: string;
  notes: string;
  status: string;
};

export type ScheduleEditDraft = ScheduleCreateDraft & {
  originalStartsAt: string;
};

export type TaskCreateDraft = {
  title: string;
  linkUrl: string;
  notes: string;
  status: string;
};

export type TaskEditDraft = TaskCreateDraft;

export type ScheduleCreateRequest = {
  requestId: string;
  stageId: string | null;
  title: string;
  startsAt: string;
  timeZone: typeof SCHEDULE_TIME_ZONE;
  location: string;
  joinUrl: string;
  materials: string;
  notes: string;
  status: ScheduleStatus;
};

export type ScheduleEditRequest = {
  revision: number;
  stageId: string | null;
  title: string;
  startsAt: string;
  timeZone: typeof SCHEDULE_TIME_ZONE;
  location: string;
  joinUrl: string;
  materials: string;
  notes: string;
  status: ScheduleStatus;
};

export type TaskCreateRequest = {
  requestId: string;
  title: string;
  linkUrl: string;
  notes: string;
  status: TaskStatus;
};

export type TaskEditRequest = {
  revision: number;
  title: string;
  linkUrl: string;
  notes: string;
  status: TaskStatus;
};

const KST_MINUTE = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

export function normalizePlanningTitle(value: string): string | null {
  const stripped = stripField(value);
  if (stripped.length < 1 || stripped.length > MAX_PLANNING_TITLE) return null;
  return stripped;
}

export function normalizePlanningText(value: string, max: number): string | null {
  const stripped = stripField(value);
  if (stripped.length > max) return null;
  return stripped;
}

function hasForbiddenPlanningUrlChar(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x20 || code === 0x7f || code === 0x5c) return true;
  }
  return false;
}

export function isSafePlanningUrl(value: string): boolean {
  if (value.length < 1 || value.length > MAX_PLANNING_DETAIL) return false;
  if (hasForbiddenPlanningUrlChar(value)) return false;
  if (!/^https?:\/\//i.test(value)) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:")
      && url.hostname !== ""
      && url.username === ""
      && url.password === "";
  } catch {
    return false;
  }
}

export function normalizePlanningUrl(value: string): string | null {
  const stripped = stripField(value);
  if (stripped.length === 0) return "";
  if (!isSafePlanningUrl(stripped)) return null;
  return stripped;
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

function padYear(value: number): string {
  return String(value).padStart(4, "0");
}

function divideFloor(dividend: bigint, divisor: bigint): bigint {
  const quotient = dividend / divisor;
  const remainder = dividend % divisor;
  if (remainder !== BigInt(0) && dividend < BigInt(0)) return quotient - BigInt(1);
  return quotient;
}

const KST_OFFSET_MICROS = BigInt(9) * BigInt(60) * BigInt(60) * BigInt(1000000);

export function kstMinuteFromStartsAt(startsAt: string): string | null {
  const parsed = parseIsoDateTime(startsAt);
  if (!parsed || !isPlanningDateTime(startsAt)) return null;
  const kstMs = divideFloor(parsed.utcMicros + KST_OFFSET_MICROS, BigInt(1000));
  const msNumber = Number(kstMs);
  if (!Number.isFinite(msNumber)) return null;
  const shifted = new Date(msNumber);
  if (Number.isNaN(shifted.getTime())) return null;
  const year = shifted.getUTCFullYear();
  if (!Number.isInteger(year) || year < 1 || year > 9999) return null;
  return `${padYear(year)}-${pad2(shifted.getUTCMonth() + 1)}-${pad2(shifted.getUTCDate())}T${pad2(shifted.getUTCHours())}:${pad2(shifted.getUTCMinutes())}`;
}

export function startsAtFromKstMinute(value: string): string | null {
  const match = KST_MINUTE.exec(value);
  if (!match) return null;
  const startsAt = `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:00+09:00`;
  return isPlanningDateTime(startsAt) ? startsAt : null;
}

export function resolveScheduleStartsAt(draft: ScheduleCreateDraft, originalStartsAt?: string): string | null {
  if (typeof originalStartsAt === "string") {
    const displayed = kstMinuteFromStartsAt(originalStartsAt);
    if (displayed !== null && draft.startsAtKst === displayed) return originalStartsAt;
  }
  return startsAtFromKstMinute(draft.startsAtKst);
}

function normalizeStageId(value: string): string | null | undefined {
  const stripped = stripField(value);
  if (stripped.length === 0) return null;
  return isUuid(stripped) ? stripped : undefined;
}

function normalizeScheduleFields(draft: ScheduleCreateDraft, originalStartsAt?: string): Omit<ScheduleCreateRequest, "requestId"> | null {
  const stageId = normalizeStageId(draft.stageId);
  const title = normalizePlanningTitle(draft.title);
  const startsAt = resolveScheduleStartsAt(draft, originalStartsAt);
  const location = normalizePlanningText(draft.location, MAX_PLANNING_DETAIL);
  const joinUrl = normalizePlanningUrl(draft.joinUrl);
  const materials = normalizePlanningText(draft.materials, MAX_PLANNING_DETAIL);
  const notes = normalizePlanningText(draft.notes, MAX_PLANNING_NOTES);
  if (stageId === undefined || !title || !startsAt || location === null || joinUrl === null
    || materials === null || notes === null || !isScheduleStatus(draft.status)) {
    return null;
  }
  return {
    stageId,
    title,
    startsAt,
    timeZone: SCHEDULE_TIME_ZONE,
    location,
    joinUrl,
    materials,
    notes,
    status: draft.status,
  };
}

export function scheduleCreatePayload(requestId: string, draft: ScheduleCreateDraft): ScheduleCreateRequest | null {
  if (!isUuid(requestId)) return null;
  const fields = normalizeScheduleFields(draft);
  if (!fields) return null;
  return { requestId, ...fields };
}

export function scheduleEditPayload(revision: number, draft: ScheduleEditDraft): ScheduleEditRequest | null {
  if (!isSafeRevision(revision)) return null;
  const fields = normalizeScheduleFields(draft, draft.originalStartsAt);
  if (!fields) return null;
  return { revision, ...fields };
}

export function taskCreatePayload(requestId: string, draft: TaskCreateDraft): TaskCreateRequest | null {
  if (!isUuid(requestId) || !isTaskStatus(draft.status)) return null;
  const title = normalizePlanningTitle(draft.title);
  const linkUrl = normalizePlanningUrl(draft.linkUrl);
  const notes = normalizePlanningText(draft.notes, MAX_PLANNING_NOTES);
  if (!title || linkUrl === null || notes === null) return null;
  return { requestId, title, linkUrl, notes, status: draft.status };
}

export function taskEditPayload(revision: number, draft: TaskEditDraft): TaskEditRequest | null {
  if (!isSafeRevision(revision) || !isTaskStatus(draft.status)) return null;
  const title = normalizePlanningTitle(draft.title);
  const linkUrl = normalizePlanningUrl(draft.linkUrl);
  const notes = normalizePlanningText(draft.notes, MAX_PLANNING_NOTES);
  if (!title || linkUrl === null || notes === null) return null;
  return { revision, title, linkUrl, notes, status: draft.status };
}

export function sameScheduleCreateContent(left: ScheduleCreateRequest, right: ScheduleCreateDraft): boolean {
  const normalized = scheduleCreatePayload(left.requestId, right);
  return normalized !== null
    && normalized.stageId === left.stageId
    && normalized.title === left.title
    && normalized.startsAt === left.startsAt
    && normalized.timeZone === left.timeZone
    && normalized.location === left.location
    && normalized.joinUrl === left.joinUrl
    && normalized.materials === left.materials
    && normalized.notes === left.notes
    && normalized.status === left.status;
}

export function sameTaskCreateContent(left: TaskCreateRequest, right: TaskCreateDraft): boolean {
  const normalized = taskCreatePayload(left.requestId, right);
  return normalized !== null
    && normalized.title === left.title
    && normalized.linkUrl === left.linkUrl
    && normalized.notes === left.notes
    && normalized.status === left.status;
}

export function scheduleEditResponseMatches(
  request: ScheduleEditRequest,
  view: ScheduleView,
  applicationId: string,
  scheduleId: string,
): boolean {
  return view.id === scheduleId
    && view.applicationId === applicationId
    && view.stageId === request.stageId
    && view.title === request.title
    && sameDateTimeInstant(view.startsAt, request.startsAt)
    && view.timeZone === request.timeZone
    && view.location === request.location
    && view.joinUrl === request.joinUrl
    && view.materials === request.materials
    && view.notes === request.notes
    && view.status === request.status
    && view.hiddenAt === null;
}

export function taskEditResponseMatches(
  request: TaskEditRequest,
  view: TaskView,
  applicationId: string,
  taskId: string,
): boolean {
  return view.id === taskId
    && view.applicationId === applicationId
    && view.title === request.title
    && view.linkUrl === request.linkUrl
    && view.notes === request.notes
    && view.status === request.status
    && view.hiddenAt === null;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" ? value as Record<string, unknown> : null;
}

export function isScheduleCreateRequest(value: unknown): value is ScheduleCreateRequest {
  const item = asRecord(value);
  if (!item) return false;
  if (typeof item.requestId !== "string" || (item.stageId !== null && typeof item.stageId !== "string")) return false;
  if (typeof item.title !== "string" || typeof item.startsAt !== "string" || typeof item.timeZone !== "string") return false;
  if (typeof item.location !== "string" || typeof item.joinUrl !== "string") return false;
  if (typeof item.materials !== "string" || typeof item.notes !== "string" || typeof item.status !== "string") return false;
  const payload = scheduleCreatePayload(item.requestId, {
    stageId: item.stageId ?? "",
    title: item.title,
    startsAtKst: kstMinuteFromStartsAt(item.startsAt) ?? "",
    location: item.location,
    joinUrl: item.joinUrl,
    materials: item.materials,
    notes: item.notes,
    status: item.status,
  });
  return payload !== null
    && payload.requestId === item.requestId
    && payload.stageId === item.stageId
    && payload.title === item.title
    && payload.startsAt === item.startsAt
    && payload.timeZone === item.timeZone
    && payload.location === item.location
    && payload.joinUrl === item.joinUrl
    && payload.materials === item.materials
    && payload.notes === item.notes
    && payload.status === item.status;
}

export function isScheduleEditRequest(value: unknown): value is ScheduleEditRequest {
  const item = asRecord(value);
  if (!item || !isSafeRevision(item.revision)) return false;
  if (item.stageId !== null && typeof item.stageId !== "string") return false;
  if (typeof item.title !== "string" || typeof item.startsAt !== "string" || typeof item.timeZone !== "string") return false;
  if (typeof item.location !== "string" || typeof item.joinUrl !== "string") return false;
  if (typeof item.materials !== "string" || typeof item.notes !== "string" || typeof item.status !== "string") return false;
  const payload = scheduleEditPayload(item.revision, {
    stageId: item.stageId ?? "",
    title: item.title,
    startsAtKst: kstMinuteFromStartsAt(item.startsAt) ?? "",
    originalStartsAt: item.startsAt,
    location: item.location,
    joinUrl: item.joinUrl,
    materials: item.materials,
    notes: item.notes,
    status: item.status,
  });
  return payload !== null
    && payload.revision === item.revision
    && payload.stageId === item.stageId
    && payload.title === item.title
    && payload.startsAt === item.startsAt
    && payload.timeZone === item.timeZone
    && payload.location === item.location
    && payload.joinUrl === item.joinUrl
    && payload.materials === item.materials
    && payload.notes === item.notes
    && payload.status === item.status;
}

export function isTaskCreateRequest(value: unknown): value is TaskCreateRequest {
  const item = asRecord(value);
  if (!item) return false;
  if (typeof item.requestId !== "string" || typeof item.title !== "string") return false;
  if (typeof item.linkUrl !== "string" || typeof item.notes !== "string" || typeof item.status !== "string") return false;
  const payload = taskCreatePayload(item.requestId, {
    title: item.title, linkUrl: item.linkUrl, notes: item.notes, status: item.status,
  });
  return payload !== null
    && payload.requestId === item.requestId
    && payload.title === item.title
    && payload.linkUrl === item.linkUrl
    && payload.notes === item.notes
    && payload.status === item.status;
}

export function isTaskEditRequest(value: unknown): value is TaskEditRequest {
  const item = asRecord(value);
  if (!item || !isSafeRevision(item.revision) || typeof item.title !== "string") return false;
  if (typeof item.linkUrl !== "string" || typeof item.notes !== "string" || typeof item.status !== "string") return false;
  const payload = taskEditPayload(item.revision, {
    title: item.title, linkUrl: item.linkUrl, notes: item.notes, status: item.status,
  });
  return payload !== null
    && payload.revision === item.revision
    && payload.title === item.title
    && payload.linkUrl === item.linkUrl
    && payload.notes === item.notes
    && payload.status === item.status;
}
