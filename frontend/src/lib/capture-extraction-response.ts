import { isUuid } from "./application-response.ts";
import {
  isExtractionDateTime, isPreviewChunkText, MAX_EXTRACTED_CHARS, PREVIEW_CHUNK_CHARS,
} from "./document-extraction-response.ts";
import type { PageResult } from "./document-response.ts";
import { isPreparationFileInfo, type PreparationFileInfo } from "./preparation-response.ts";

export const CAPTURE_EXTRACTION_KIND = "QUESTION_CAPTURE";
export const CAPTURE_EXTRACTION_PIPELINE = "capture-ocr-v1";
export const CAPTURE_OCR_ENGINE = "tesseract-5.5.6-kor-eng";
export const CAPTURE_REQUIRED_SUCCESS_WARNINGS = ["OCR_UNVERIFIED", "LAYOUT_UNVERIFIED"] as const;
export const CAPTURE_EXTRACTION_STATUSES = ["QUEUED", "RUNNING", "SUCCEEDED", "FAILED"] as const;
export const CAPTURE_EXTRACTION_FAILURE_CODES = [
  "NO_EXTRACTABLE_TEXT", "LIMIT_EXCEEDED", "PARSE_FAILED", "TIMEOUT", "UNSUPPORTED_MEDIA",
  "WORKER_INTERRUPTED", "FILE_UNAVAILABLE", "SOURCE_UNAVAILABLE", "INTERNAL_ERROR",
] as const;

export type CaptureExtractionStatus = typeof CAPTURE_EXTRACTION_STATUSES[number];
export type CaptureExtractionFailureCode = typeof CAPTURE_EXTRACTION_FAILURE_CODES[number];
export type CaptureExtractionWarning = typeof CAPTURE_REQUIRED_SUCCESS_WARNINGS[number];

export type CaptureExtractionView = {
  id: string;
  kind: typeof CAPTURE_EXTRACTION_KIND;
  applicationId: string;
  captureId: string;
  file: PreparationFileInfo;
  status: CaptureExtractionStatus;
  engine: typeof CAPTURE_OCR_ENGINE;
  pipelineVersion: typeof CAPTURE_EXTRACTION_PIPELINE;
  failureCode: CaptureExtractionFailureCode | null;
  retryOf: string | null;
  charCount: number | null;
  completeness: "UNVERIFIED" | null;
  warnings: CaptureExtractionWarning[];
  sourceHidden: boolean;
  revision: number;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
};

export type CaptureExtractionPreviewItem = {
  position: number;
  text: string;
};

export type CaptureExtractionPreview = {
  extractionId: string;
  captureId: string;
  completeness: "UNVERIFIED";
  warnings: CaptureExtractionWarning[];
  items: CaptureExtractionPreviewItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

const VIEW_KEYS = [
  "id", "kind", "applicationId", "captureId", "file", "status", "engine", "pipelineVersion",
  "failureCode", "retryOf", "charCount", "completeness", "warnings", "sourceHidden", "revision",
  "createdAt", "startedAt", "finishedAt",
] as const;

const PREVIEW_KEYS = [
  "extractionId", "captureId", "completeness", "warnings", "items",
  "page", "size", "totalElements", "totalPages",
] as const;

const PAGE_KEYS = ["items", "page", "size", "totalElements", "totalPages"] as const;

function hasOwn(item: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(item, key);
}

function hasExactKeys(item: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(item);
  if (actual.length !== keys.length) return false;
  return keys.every(key => hasOwn(item, key));
}

function isNonNegativeInt(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0;
}

function isPositiveInt(value: unknown): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 1;
}

function includesValue<T extends string>(allowed: readonly T[], value: unknown): value is T {
  return typeof value === "string" && (allowed as readonly string[]).includes(value);
}

export function isCaptureExtractionStatus(value: unknown): value is CaptureExtractionStatus {
  return includesValue(CAPTURE_EXTRACTION_STATUSES, value);
}

export function isCaptureExtractionFailureCode(value: unknown): value is CaptureExtractionFailureCode {
  return includesValue(CAPTURE_EXTRACTION_FAILURE_CODES, value);
}

export function isCaptureExtractionWarning(value: unknown): value is CaptureExtractionWarning {
  return includesValue(CAPTURE_REQUIRED_SUCCESS_WARNINGS, value);
}

function isWarningList(value: unknown, requireSuccessWarnings: boolean): value is CaptureExtractionWarning[] {
  if (!Array.isArray(value) || !value.every(isCaptureExtractionWarning)) return false;
  const unique = new Set(value);
  if (unique.size !== value.length) return false;
  if (!requireSuccessWarnings) return value.length === 0;
  return CAPTURE_REQUIRED_SUCCESS_WARNINGS.every(code => unique.has(code));
}

function isNullableDateTime(value: unknown): value is string | null {
  return value === null || isExtractionDateTime(value);
}

function isPendingResult(item: Record<string, unknown>): boolean {
  return item.charCount === null && item.completeness === null && isWarningList(item.warnings, false);
}

function isSuccessResult(item: Record<string, unknown>): boolean {
  return isPositiveInt(item.charCount) && item.charCount <= MAX_EXTRACTED_CHARS
    && item.completeness === "UNVERIFIED" && isWarningList(item.warnings, true);
}

function isStatusConsistent(item: Record<string, unknown>): boolean {
  if (!isCaptureExtractionStatus(item.status) || !hasOwn(item, "failureCode") || !hasOwn(item, "startedAt")
    || !hasOwn(item, "finishedAt") || !hasOwn(item, "charCount") || !hasOwn(item, "completeness")) {
    return false;
  }
  if (!isNullableDateTime(item.startedAt) || !isNullableDateTime(item.finishedAt)) return false;
  if (item.status === "QUEUED") {
    return item.startedAt === null && item.finishedAt === null && item.failureCode === null && isPendingResult(item);
  }
  if (item.status === "RUNNING") {
    return isExtractionDateTime(item.startedAt) && item.finishedAt === null && item.failureCode === null
      && isPendingResult(item);
  }
  if (item.status === "SUCCEEDED") {
    return isExtractionDateTime(item.startedAt) && isExtractionDateTime(item.finishedAt)
      && item.failureCode === null && isSuccessResult(item);
  }
  return isExtractionDateTime(item.finishedAt) && isCaptureExtractionFailureCode(item.failureCode)
    && isPendingResult(item);
}

export function isCaptureExtractionView(
  value: unknown,
  expected?: { applicationId?: string; captureId?: string; extractionId?: string },
): value is CaptureExtractionView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (!hasExactKeys(item, VIEW_KEYS)) return false;
  if (!isUuid(item.id) || (expected?.extractionId !== undefined && item.id !== expected.extractionId)) return false;
  if (item.kind !== CAPTURE_EXTRACTION_KIND || item.pipelineVersion !== CAPTURE_EXTRACTION_PIPELINE) return false;
  if (item.engine !== CAPTURE_OCR_ENGINE) return false;
  if (!isUuid(item.applicationId) || !isUuid(item.captureId)) return false;
  if (expected?.applicationId !== undefined && item.applicationId !== expected.applicationId) return false;
  if (expected?.captureId !== undefined && item.captureId !== expected.captureId) return false;
  if (!isPreparationFileInfo(item.file) || typeof item.sourceHidden !== "boolean") return false;
  if (!isNonNegativeInt(item.revision)) return false;
  if (!hasOwn(item, "retryOf") || (item.retryOf !== null && !isUuid(item.retryOf))) return false;
  if (item.retryOf === item.id) return false;
  if (!isExtractionDateTime(item.createdAt)) return false;
  return isStatusConsistent(item);
}

export function isCaptureExtractionPage(
  value: unknown,
  expected: { applicationId: string; captureId: string },
): value is PageResult<CaptureExtractionView> {
  if (!value || typeof value !== "object" || !isUuid(expected.applicationId) || !isUuid(expected.captureId)) {
    return false;
  }
  const item = value as Record<string, unknown>;
  if (!hasExactKeys(item, PAGE_KEYS) || !Array.isArray(item.items)) return false;
  if (!isNonNegativeInt(item.page) || !isPositiveInt(item.size) || item.size > 100) return false;
  if (!isNonNegativeInt(item.totalElements) || !isNonNegativeInt(item.totalPages)) return false;
  if (item.items.length > item.size) return false;
  const ids = new Set<string>();
  for (const entry of item.items) {
    if (!isCaptureExtractionView(entry, expected)) return false;
    if (ids.has(entry.id)) return false;
    ids.add(entry.id);
  }
  return true;
}

export function isCaptureExtractionPreviewItem(value: unknown): value is CaptureExtractionPreviewItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return hasExactKeys(item, ["position", "text"]) && isPositiveInt(item.position) && isPreviewChunkText(item.text);
}

export function isCaptureExtractionPreview(
  value: unknown,
  expected: { extractionId: string; captureId: string; page: number; size: number },
): value is CaptureExtractionPreview {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (!hasExactKeys(item, PREVIEW_KEYS)) return false;
  if (item.extractionId !== expected.extractionId || !isUuid(item.extractionId)) return false;
  if (item.captureId !== expected.captureId || !isUuid(item.captureId)) return false;
  if (item.completeness !== "UNVERIFIED" || !isWarningList(item.warnings, true)) return false;
  if (item.page !== expected.page || item.size !== expected.size) return false;
  if (!isNonNegativeInt(item.page) || !isPositiveInt(item.size) || item.size > 50) return false;
  if (!isNonNegativeInt(item.totalElements) || !isNonNegativeInt(item.totalPages)) return false;
  if (!Array.isArray(item.items) || item.items.length > item.size) return false;
  if (!item.items.every(isCaptureExtractionPreviewItem)) return false;
  const start = item.page * item.size;
  for (let index = 0; index < item.items.length; index += 1) {
    const previewItem = item.items[index] as CaptureExtractionPreviewItem;
    if (previewItem.position !== start + index + 1) return false;
  }
  return true;
}

export function captureChunkCandidateId(extractionId: string, position: number): string {
  return `${extractionId}:${position}`;
}

export function captureExtractionStatusLabel(status: CaptureExtractionStatus): string {
  if (status === "QUEUED") return "읽기 대기 중";
  if (status === "RUNNING") return "캡처를 읽는 중";
  if (status === "SUCCEEDED") return "읽기 완료 · 직접 확인 필요";
  return "읽기 실패";
}

export function captureExtractionFailureLabel(code: CaptureExtractionFailureCode): string {
  if (code === "NO_EXTRACTABLE_TEXT") return "읽을 수 있는 글자가 없습니다. 문항을 직접 입력해 주세요.";
  if (code === "LIMIT_EXCEEDED") return "이미지가 너무 커서 읽기를 중단했습니다. 다시 캡처하거나 직접 입력해 주세요.";
  if (code === "PARSE_FAILED") return "캡처를 해석하지 못했습니다. 다시 시도하거나 직접 입력해 주세요.";
  if (code === "TIMEOUT") return "제한 시간 안에 읽기를 마치지 못했습니다. 다시 시도할 수 있습니다.";
  if (code === "UNSUPPORTED_MEDIA") return "이 파일 형식은 읽을 수 없습니다.";
  if (code === "WORKER_INTERRUPTED") return "읽기 작업이 중간에 끊겼습니다. 다시 시도할 수 있습니다.";
  if (code === "FILE_UNAVAILABLE") return "원본 파일을 열 수 없어 읽지 못했습니다. 다시 시도할 수 있습니다.";
  if (code === "SOURCE_UNAVAILABLE") return "이 캡처를 더 이상 읽을 수 없습니다. 문항은 직접 입력해 주세요.";
  return "읽기 처리 중 문제가 생겼습니다. 다시 시도할 수 있습니다.";
}

export function captureExtractionWarningLabel(code: CaptureExtractionWarning): string {
  if (code === "LAYOUT_UNVERIFIED") {
    return "여러 단이나 표가 있으면 글 순서가 원본과 다를 수 있습니다. 원본과 대조해 주세요.";
  }
  return "읽은 글은 확인되지 않았습니다. 빠진 글자나 잘못된 글자가 있을 수 있습니다.";
}

export { PREVIEW_CHUNK_CHARS };
