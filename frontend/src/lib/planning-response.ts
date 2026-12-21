import { isUuid } from "./application-response.ts";
import { parseIsoDateTime, stripField } from "./application-edit-request.ts";
import { isPage, type PageResult } from "./document-response.ts";

export const SCHEDULE_STATUSES = ["PLANNED", "COMPLETED", "CANCELLED"] as const;
export const TASK_STATUSES = ["OPEN", "COMPLETED"] as const;
export const SCHEDULE_TIME_ZONE = "Asia/Seoul";
export const MAX_PLANNING_TITLE = 200;
export const MAX_PLANNING_NOTES = 4000;
export const MAX_PLANNING_DETAIL = 2000;

export type ScheduleStatus = typeof SCHEDULE_STATUSES[number];
export type TaskStatus = typeof TASK_STATUSES[number];

export type ScheduleView = {
  id: string;
  applicationId: string;
  stageId: string | null;
  stageTitle: string | null;
  stageHidden: boolean;
  title: string;
  startsAt: string;
  timeZone: typeof SCHEDULE_TIME_ZONE;
  location: string;
  joinUrl: string;
  materials: string;
  notes: string;
  status: ScheduleStatus;
  completedAt: string | null;
  revision: number;
  hiddenAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type UpcomingScheduleView = ScheduleView & {
  companyName: string;
  jobTitle: string;
};

export type UpcomingResult = {
  items: UpcomingScheduleView[];
  asOf: string;
};

export type TaskView = {
  id: string;
  applicationId: string;
  title: string;
  linkUrl: string;
  notes: string;
  status: TaskStatus;
  completedAt: string | null;
  revision: number;
  hiddenAt: string | null;
  createdAt: string;
  updatedAt: string;
};

function isNonNegativeInt(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function includesValue<T extends string>(allowed: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

function hasOwn(item: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(item, key);
}

export function utcYearOfDateTime(value: string): number | null {
  const parsed = parseIsoDateTime(value);
  if (!parsed) return null;
  const millis = parsed.utcMicros / BigInt(1000);
  const msNumber = Number(millis);
  if (!Number.isFinite(msNumber)) return null;
  const year = new Date(msNumber).getUTCFullYear();
  return Number.isInteger(year) ? year : null;
}

export function isPlanningDateTime(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const year = utcYearOfDateTime(value);
  return year !== null && year >= 1 && year <= 9999;
}

export function comparePlanningDateTime(left: string, right: string): number | null {
  const parsedLeft = parseIsoDateTime(left);
  const parsedRight = parseIsoDateTime(right);
  if (!parsedLeft || !parsedRight) return null;
  if (parsedLeft.utcMicros === parsedRight.utcMicros) return 0;
  return parsedLeft.utcMicros < parsedRight.utcMicros ? -1 : 1;
}

export function isScheduleStatus(value: unknown): value is ScheduleStatus {
  return includesValue(SCHEDULE_STATUSES, value);
}

export function isTaskStatus(value: unknown): value is TaskStatus {
  return includesValue(TASK_STATUSES, value);
}

export function isNormalizedPlanningTitle(value: unknown): value is string {
  return typeof value === "string"
    && value === stripField(value)
    && value.length >= 1
    && value.length <= MAX_PLANNING_TITLE;
}

export function isNormalizedPlanningText(value: unknown, max: number): value is string {
  return typeof value === "string" && value === stripField(value) && value.length <= max;
}

function isCompletedAtConsistent(status: string, completedAt: unknown, completedStatus: string): boolean {
  if (status === completedStatus) return isPlanningDateTime(completedAt);
  return completedAt === null;
}

function isStageLinkConsistent(item: Record<string, unknown>): boolean {
  if (!hasOwn(item, "stageId") || !hasOwn(item, "stageTitle") || !hasOwn(item, "stageHidden")) return false;
  if (typeof item.stageHidden !== "boolean") return false;
  if (item.stageId === null) return item.stageTitle === null && item.stageHidden === false;
  return isUuid(item.stageId) && isNormalizedPlanningTitle(item.stageTitle);
}

export function isScheduleView(value: unknown, applicationId: string, scheduleId?: string): value is ScheduleView {
  if (!value || typeof value !== "object" || !isUuid(applicationId)) return false;
  const item = value as Record<string, unknown>;
  if (!isUuid(item.id) || (scheduleId !== undefined && item.id !== scheduleId)) return false;
  if (item.applicationId !== applicationId || !isUuid(item.applicationId)) return false;
  if (!isStageLinkConsistent(item)) return false;
  if (!isNormalizedPlanningTitle(item.title) || !isPlanningDateTime(item.startsAt)) return false;
  if (item.timeZone !== SCHEDULE_TIME_ZONE) return false;
  if (!isNormalizedPlanningText(item.location, MAX_PLANNING_DETAIL)) return false;
  if (!isNormalizedPlanningText(item.joinUrl, MAX_PLANNING_DETAIL)) return false;
  if (!isNormalizedPlanningText(item.materials, MAX_PLANNING_DETAIL)) return false;
  if (!isNormalizedPlanningText(item.notes, MAX_PLANNING_NOTES)) return false;
  if (!isScheduleStatus(item.status) || !hasOwn(item, "completedAt")) return false;
  if (!isCompletedAtConsistent(item.status, item.completedAt, "COMPLETED")) return false;
  if (!isNonNegativeInt(item.revision) || !hasOwn(item, "hiddenAt")) return false;
  if (item.hiddenAt !== null && !isPlanningDateTime(item.hiddenAt)) return false;
  if (!isPlanningDateTime(item.createdAt) || !isPlanningDateTime(item.updatedAt)) return false;
  return true;
}

export function isActiveScheduleView(value: unknown, applicationId: string, scheduleId?: string): value is ScheduleView {
  return isScheduleView(value, applicationId, scheduleId) && value.hiddenAt === null;
}

export function isUpcomingScheduleView(value: unknown): value is UpcomingScheduleView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (typeof item.applicationId !== "string" || !isUuid(item.applicationId)) return false;
  if (!isActiveScheduleView(value, item.applicationId)) return false;
  if (item.status !== "PLANNED" || item.completedAt !== null) return false;
  return typeof item.companyName === "string" && item.companyName.length > 0
    && typeof item.jobTitle === "string" && item.jobTitle.length > 0;
}

export function isUpcomingResult(value: unknown, size: number): value is UpcomingResult {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (!Array.isArray(item.items) || !isPlanningDateTime(item.asOf)) return false;
  if (!Number.isSafeInteger(size) || size < 1 || size > 20) return false;
  if (item.items.length > size) return false;
  const ids = new Set<string>();
  for (const entry of item.items) {
    if (!isUpcomingScheduleView(entry)) return false;
    const compared = comparePlanningDateTime(entry.startsAt, item.asOf);
    if (compared === null || compared < 0) return false;
    if (ids.has(entry.id)) return false;
    ids.add(entry.id);
  }
  return true;
}

export function isTaskView(value: unknown, applicationId: string, taskId?: string): value is TaskView {
  if (!value || typeof value !== "object" || !isUuid(applicationId)) return false;
  const item = value as Record<string, unknown>;
  if (!isUuid(item.id) || (taskId !== undefined && item.id !== taskId)) return false;
  if (item.applicationId !== applicationId || !isUuid(item.applicationId)) return false;
  if (!isNormalizedPlanningTitle(item.title)) return false;
  if (!isNormalizedPlanningText(item.linkUrl, MAX_PLANNING_DETAIL)) return false;
  if (!isNormalizedPlanningText(item.notes, MAX_PLANNING_NOTES)) return false;
  if (!isTaskStatus(item.status) || !hasOwn(item, "completedAt")) return false;
  if (!isCompletedAtConsistent(item.status, item.completedAt, "COMPLETED")) return false;
  if (!isNonNegativeInt(item.revision) || !hasOwn(item, "hiddenAt")) return false;
  if (item.hiddenAt !== null && !isPlanningDateTime(item.hiddenAt)) return false;
  if (!isPlanningDateTime(item.createdAt) || !isPlanningDateTime(item.updatedAt)) return false;
  return true;
}

export function isActiveTaskView(value: unknown, applicationId: string, taskId?: string): value is TaskView {
  return isTaskView(value, applicationId, taskId) && value.hiddenAt === null;
}

function isActiveScheduleItem(applicationId: string): (item: unknown) => item is ScheduleView {
  return (item: unknown): item is ScheduleView => isActiveScheduleView(item, applicationId);
}

function isActiveTaskItem(applicationId: string): (item: unknown) => item is TaskView {
  return (item: unknown): item is TaskView => isActiveTaskView(item, applicationId);
}

export function isSchedulePage(value: unknown, applicationId: string): value is PageResult<ScheduleView> {
  if (!isPage(value, isActiveScheduleItem(applicationId))) return false;
  const ids = new Set<string>();
  for (const item of value.items) {
    if (ids.has(item.id)) return false;
    ids.add(item.id);
  }
  return true;
}

export function isTaskPage(value: unknown, applicationId: string): value is PageResult<TaskView> {
  if (!isPage(value, isActiveTaskItem(applicationId))) return false;
  const ids = new Set<string>();
  for (const item of value.items) {
    if (ids.has(item.id)) return false;
    ids.add(item.id);
  }
  return true;
}

export function isCreatedScheduleReplay(value: unknown, applicationId: string): value is ScheduleView {
  return isScheduleView(value, applicationId);
}

export function isCreatedTaskReplay(value: unknown, applicationId: string): value is TaskView {
  return isTaskView(value, applicationId);
}

export function isHiddenScheduleReplay(view: ScheduleView): boolean {
  return view.hiddenAt !== null;
}

export function isHiddenTaskReplay(view: TaskView): boolean {
  return view.hiddenAt !== null;
}
