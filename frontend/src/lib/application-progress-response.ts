import { isIsoDateTime, isUuid } from "./application-response.ts";
import { stripField } from "./application-edit-request.ts";
import { isPage, type PageResult } from "./document-response.ts";

export const STAGE_KINDS = ["RECEIPT", "DOCUMENT", "TEST", "INTERVIEW", "OTHER"] as const;
export const STAGE_RESULTS = ["UNKNOWN", "PASSED", "FAILED"] as const;
export const OVERALL_STATUSES = ["IN_PROGRESS", "FINAL_PASSED", "FINAL_FAILED", "WITHDRAWN"] as const;
export const MAX_STAGE_TITLE = 200;

export type StageKind = typeof STAGE_KINDS[number];
export type StageResult = typeof STAGE_RESULTS[number];
export type OverallStatus = typeof OVERALL_STATUSES[number];
export type SubmissionStatus = "PREPARING" | "SUBMITTED";

export type ProgressView = {
  applicationId: string;
  companyName: string;
  postingTitle: string;
  submissionStatus: SubmissionStatus;
  overallStatus: OverallStatus;
  revision: number;
  updatedAt: string | null;
};

export type StageView = {
  id: string;
  applicationId: string;
  kind: StageKind;
  title: string;
  result: StageResult;
  position: number;
  revision: number;
  hiddenAt: string | null;
  createdAt: string;
  updatedAt: string;
};

function isNonNegativeInt(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function isPositiveInt(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 1;
}

function includesValue<T extends string>(allowed: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

export function isStageKind(value: unknown): value is StageKind {
  return includesValue(STAGE_KINDS, value);
}

export function isStageResult(value: unknown): value is StageResult {
  return includesValue(STAGE_RESULTS, value);
}

export function isOverallStatus(value: unknown): value is OverallStatus {
  return includesValue(OVERALL_STATUSES, value);
}

export function isSubmissionStatus(value: unknown): value is SubmissionStatus {
  return value === "PREPARING" || value === "SUBMITTED";
}

export function isNormalizedStageTitle(value: unknown): value is string {
  return typeof value === "string"
    && value === stripField(value)
    && value.length >= 1
    && value.length <= MAX_STAGE_TITLE;
}

export function isProgressView(value: unknown, applicationId: string): value is ProgressView {
  if (!value || typeof value !== "object" || !isUuid(applicationId)) return false;
  const item = value as Record<string, unknown>;
  if (item.applicationId !== applicationId || !isUuid(item.applicationId)) return false;
  if (typeof item.companyName !== "string" || !item.companyName.trim()
    || typeof item.postingTitle !== "string" || !item.postingTitle.trim()) return false;
  if (!isSubmissionStatus(item.submissionStatus) || !isOverallStatus(item.overallStatus)) return false;
  if (!isNonNegativeInt(item.revision)) return false;
  if (item.updatedAt !== null && !isIsoDateTime(item.updatedAt)) return false;
  return true;
}

export function isStageView(value: unknown, applicationId: string, stageId?: string): value is StageView {
  if (!value || typeof value !== "object" || !isUuid(applicationId)) return false;
  const item = value as Record<string, unknown>;
  if (!isUuid(item.id) || (stageId !== undefined && item.id !== stageId)) return false;
  if (item.applicationId !== applicationId || !isUuid(item.applicationId)) return false;
  if (!isStageKind(item.kind) || !isNormalizedStageTitle(item.title) || !isStageResult(item.result)) return false;
  if (!isPositiveInt(item.position) || !isNonNegativeInt(item.revision)) return false;
  if (item.hiddenAt !== null && !isIsoDateTime(item.hiddenAt)) return false;
  if (!isIsoDateTime(item.createdAt) || !isIsoDateTime(item.updatedAt)) return false;
  return true;
}

export function isActiveStageView(value: unknown, applicationId: string, stageId?: string): value is StageView {
  return isStageView(value, applicationId, stageId) && value.hiddenAt === null;
}

function isActiveStageItem(applicationId: string): (item: unknown) => item is StageView {
  return (item: unknown): item is StageView => isActiveStageView(item, applicationId);
}

export function isStagePage(value: unknown, applicationId: string): value is PageResult<StageView> {
  if (!isPage(value, isActiveStageItem(applicationId))) return false;
  const ids = new Set<string>();
  for (const item of value.items) {
    if (ids.has(item.id)) return false;
    ids.add(item.id);
  }
  return true;
}

export function isCreatedStageReplay(value: unknown, applicationId: string): value is StageView {
  return isStageView(value, applicationId);
}

export function isHiddenStageReplay(view: StageView): boolean {
  return view.hiddenAt !== null;
}
