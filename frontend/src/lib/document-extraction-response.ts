import { isUuid } from "./application-response.ts";
import { parseIsoDateTime } from "./application-edit-request.ts";
import {
  DOCX_MIME, isFileInfo, PDF_MIME, type FileInfo, type PageResult,
} from "./document-response.ts";

export const EXTRACTION_KIND = "DOCUMENT_TEXT";
export const EXTRACTION_PIPELINE = "doc-text-v1";
export const PDF_ENGINE = "pdfbox-3.0.8";
export const DOCX_ENGINE = "poi-6.0.1";
export const MAX_EXTRACTED_CHARS = 100000;
export const MAX_PDF_PAGES = 100;
export const PREVIEW_CHUNK_CHARS = 2000;
export const REQUIRED_SUCCESS_WARNINGS = ["LAYOUT_UNVERIFIED", "OCR_NOT_PERFORMED"] as const;
export const EXTRACTION_STATUSES = ["QUEUED", "RUNNING", "SUCCEEDED", "FAILED"] as const;
export const EXTRACTION_FAILURE_CODES = [
  "PDF_PROTECTED", "NO_EXTRACTABLE_TEXT", "LIMIT_EXCEEDED", "PARSE_FAILED",
  "TIMEOUT", "UNSUPPORTED_MEDIA", "WORKER_INTERRUPTED", "FILE_UNAVAILABLE",
  "INTERNAL_ERROR",
] as const;

export type ExtractionStatus = typeof EXTRACTION_STATUSES[number];
export type ExtractionFailureCode = typeof EXTRACTION_FAILURE_CODES[number];
export type ExtractionWarning = typeof REQUIRED_SUCCESS_WARNINGS[number];

export type ExtractionView = {
  id: string;
  kind: typeof EXTRACTION_KIND;
  documentId: string;
  documentVersionId: string;
  versionNo: number;
  file: FileInfo;
  status: ExtractionStatus;
  engine: string;
  pipelineVersion: typeof EXTRACTION_PIPELINE;
  failureCode: ExtractionFailureCode | null;
  retryOf: string | null;
  charCount: number | null;
  pageCount: number | null;
  completeness: "UNVERIFIED" | null;
  warnings: ExtractionWarning[];
  reviewed: boolean;
  revision: number;
  reviewedAt: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
};

export type ExtractionPreviewItem = {
  position: number;
  text: string;
};

export type ExtractionPreview = {
  extractionId: string;
  documentVersionId: string;
  completeness: "UNVERIFIED";
  warnings: ExtractionWarning[];
  items: ExtractionPreviewItem[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
};

const VIEW_KEYS = [
  "id", "kind", "documentId", "documentVersionId", "versionNo", "file", "status", "engine",
  "pipelineVersion", "failureCode", "retryOf", "charCount", "pageCount", "completeness",
  "warnings", "reviewed", "revision", "reviewedAt", "createdAt", "startedAt", "finishedAt",
] as const;

const PREVIEW_KEYS = [
  "extractionId", "documentVersionId", "completeness", "warnings", "items",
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

export function isExtractionDateTime(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const parsed = parseIsoDateTime(value);
  if (!parsed) return false;
  const millis = parsed.utcMicros / BigInt(1000);
  const msNumber = Number(millis);
  if (!Number.isFinite(msNumber)) return false;
  const year = new Date(msNumber).getUTCFullYear();
  return Number.isInteger(year) && year >= 1 && year <= 9999;
}

export function isExtractionStatus(value: unknown): value is ExtractionStatus {
  return includesValue(EXTRACTION_STATUSES, value);
}

export function isExtractionFailureCode(value: unknown): value is ExtractionFailureCode {
  return includesValue(EXTRACTION_FAILURE_CODES, value);
}

export function isExtractionWarning(value: unknown): value is ExtractionWarning {
  return includesValue(REQUIRED_SUCCESS_WARNINGS, value);
}

export function expectedEngineForMediaType(mediaType: unknown): string | null {
  if (mediaType === PDF_MIME) return PDF_ENGINE;
  if (mediaType === DOCX_MIME) return DOCX_ENGINE;
  return null;
}

function hasUnpairedSurrogate(text: string): boolean {
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(index + 1);
      if (!(next >= 0xdc00 && next <= 0xdfff)) return true;
      index += 1;
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      return true;
    }
  }
  return false;
}

function hasDisallowedPreviewControl(text: string): boolean {
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code === 9 || code === 10) continue;
    if (code < 32 || (code >= 127 && code <= 159)) return true;
  }
  return false;
}

export function isPreviewChunkText(value: unknown): value is string {
  return typeof value === "string"
    && value.length >= 1
    && value.length <= PREVIEW_CHUNK_CHARS
    && !value.includes("\r")
    && !hasDisallowedPreviewControl(value)
    && !hasUnpairedSurrogate(value);
}

function isWarningList(value: unknown, requireSuccessWarnings: boolean): value is ExtractionWarning[] {
  if (!Array.isArray(value) || !value.every(isExtractionWarning)) return false;
  const unique = new Set(value);
  if (unique.size !== value.length) return false;
  if (!requireSuccessWarnings) return value.length === 0;
  return REQUIRED_SUCCESS_WARNINGS.every(code => unique.has(code));
}

function isNullableDateTime(value: unknown): value is string | null {
  return value === null || isExtractionDateTime(value);
}

function isReviewedConsistent(item: Record<string, unknown>): boolean {
  if (typeof item.reviewed !== "boolean" || !isNonNegativeInt(item.revision) || !hasOwn(item, "reviewedAt")) {
    return false;
  }
  if (item.reviewed) {
    return item.status === "SUCCEEDED" && item.revision >= 1 && isExtractionDateTime(item.reviewedAt);
  }
  return item.reviewedAt === null;
}

function isPendingResult(item: Record<string, unknown>): boolean {
  return item.charCount === null && item.pageCount === null && item.completeness === null
    && isWarningList(item.warnings, false);
}

function isSuccessResult(item: Record<string, unknown>, mediaType: string): boolean {
  if (!isPositiveInt(item.charCount) || item.charCount > MAX_EXTRACTED_CHARS) return false;
  if (item.completeness !== "UNVERIFIED" || !isWarningList(item.warnings, true)) return false;
  if (mediaType === PDF_MIME) {
    return isPositiveInt(item.pageCount) && item.pageCount <= MAX_PDF_PAGES;
  }
  return mediaType === DOCX_MIME && item.pageCount === null;
}

function isStatusConsistent(item: Record<string, unknown>, mediaType: string): boolean {
  if (!isExtractionStatus(item.status) || !hasOwn(item, "failureCode") || !hasOwn(item, "startedAt")
    || !hasOwn(item, "finishedAt") || !hasOwn(item, "charCount") || !hasOwn(item, "pageCount")
    || !hasOwn(item, "completeness")) {
    return false;
  }
  if (!isNullableDateTime(item.startedAt) || !isNullableDateTime(item.finishedAt)) return false;
  if (item.status === "QUEUED") {
    return item.startedAt === null && item.finishedAt === null && item.failureCode === null
      && isPendingResult(item) && item.reviewed === false && item.revision === 0;
  }
  if (item.status === "RUNNING") {
    return isExtractionDateTime(item.startedAt) && item.finishedAt === null && item.failureCode === null
      && isPendingResult(item) && item.reviewed === false && item.revision === 0;
  }
  if (item.status === "SUCCEEDED") {
    return isExtractionDateTime(item.startedAt) && isExtractionDateTime(item.finishedAt)
      && item.failureCode === null && isSuccessResult(item, mediaType);
  }
  return isExtractionDateTime(item.finishedAt) && isExtractionFailureCode(item.failureCode)
    && isPendingResult(item) && item.reviewed === false && item.revision === 0;
}

export function isExtractionView(
  value: unknown,
  expected?: { documentVersionId?: string; extractionId?: string },
): value is ExtractionView {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (!hasExactKeys(item, VIEW_KEYS)) return false;
  if (!isUuid(item.id) || (expected?.extractionId !== undefined && item.id !== expected.extractionId)) return false;
  if (item.kind !== EXTRACTION_KIND || item.pipelineVersion !== EXTRACTION_PIPELINE) return false;
  if (!isUuid(item.documentId) || !isUuid(item.documentVersionId)) return false;
  if (expected?.documentVersionId !== undefined && item.documentVersionId !== expected.documentVersionId) return false;
  if (!isPositiveInt(item.versionNo) || !isFileInfo(item.file)) return false;
  const file = item.file;
  const engine = expectedEngineForMediaType(file.mediaType);
  if (!engine || item.engine !== engine) return false;
  if (!hasOwn(item, "retryOf") || (item.retryOf !== null && !isUuid(item.retryOf))) return false;
  if (item.retryOf === item.id) return false;
  if (!isExtractionDateTime(item.createdAt) || !isReviewedConsistent(item)) return false;
  return isStatusConsistent(item, file.mediaType);
}

export function isExtractionPage(
  value: unknown,
  documentVersionId: string,
): value is PageResult<ExtractionView> {
  if (!value || typeof value !== "object" || !isUuid(documentVersionId)) return false;
  const item = value as Record<string, unknown>;
  if (!hasExactKeys(item, PAGE_KEYS) || !Array.isArray(item.items)) return false;
  if (!isNonNegativeInt(item.page) || !isPositiveInt(item.size) || item.size > 100) return false;
  if (!isNonNegativeInt(item.totalElements) || !isNonNegativeInt(item.totalPages)) return false;
  if (item.items.length > item.size) return false;
  const ids = new Set<string>();
  for (const entry of item.items) {
    if (!isExtractionView(entry, { documentVersionId })) return false;
    if (ids.has(entry.id)) return false;
    ids.add(entry.id);
  }
  return true;
}

export function isExtractionPreviewItem(value: unknown): value is ExtractionPreviewItem {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return hasExactKeys(item, ["position", "text"]) && isPositiveInt(item.position) && isPreviewChunkText(item.text);
}

export function isExtractionPreview(
  value: unknown,
  expected: { extractionId: string; documentVersionId: string; page: number; size: number },
): value is ExtractionPreview {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  if (!hasExactKeys(item, PREVIEW_KEYS)) return false;
  if (item.extractionId !== expected.extractionId || !isUuid(item.extractionId)) return false;
  if (item.documentVersionId !== expected.documentVersionId || !isUuid(item.documentVersionId)) return false;
  if (item.completeness !== "UNVERIFIED" || !isWarningList(item.warnings, true)) return false;
  if (item.page !== expected.page || item.size !== expected.size) return false;
  if (!isNonNegativeInt(item.page) || !isPositiveInt(item.size) || item.size > 50) return false;
  if (!isNonNegativeInt(item.totalElements) || !isNonNegativeInt(item.totalPages)) return false;
  if (!Array.isArray(item.items) || item.items.length > item.size) return false;
  if (!item.items.every(isExtractionPreviewItem)) return false;
  const start = item.page * item.size;
  for (let index = 0; index < item.items.length; index += 1) {
    const previewItem = item.items[index] as ExtractionPreviewItem;
    if (previewItem.position !== start + index + 1) return false;
  }
  return true;
}

export function extractionStatusLabel(status: ExtractionStatus): string {
  if (status === "QUEUED") return "읽기 대기 중";
  if (status === "RUNNING") return "내용을 읽는 중";
  if (status === "SUCCEEDED") return "읽기 완료 · 검토 필요";
  return "읽기 실패";
}

export function extractionFailureLabel(code: ExtractionFailureCode): string {
  if (code === "PDF_PROTECTED") return "보호된 PDF라 내용을 읽지 못했습니다.";
  if (code === "NO_EXTRACTABLE_TEXT") return "읽을 수 있는 글자가 없습니다. 그림만 있는 문서일 수 있습니다.";
  if (code === "LIMIT_EXCEEDED") return "문서가 너무 커서 읽기를 중단했습니다.";
  if (code === "PARSE_FAILED") return "파일을 해석하지 못했습니다.";
  if (code === "TIMEOUT") return "제한 시간 안에 읽기를 마치지 못했습니다.";
  if (code === "UNSUPPORTED_MEDIA") return "이 파일 형식은 내용을 읽을 수 없습니다.";
  if (code === "WORKER_INTERRUPTED") return "읽기 작업이 중간에 끊겼습니다. 다시 시도할 수 있습니다.";
  if (code === "FILE_UNAVAILABLE") return "원본 파일을 열 수 없어 읽지 못했습니다. 다시 시도할 수 있습니다.";
  return "읽기 처리 중 문제가 생겼습니다. 다시 시도할 수 있습니다.";
}

export function extractionWarningLabel(code: ExtractionWarning): string {
  if (code === "LAYOUT_UNVERIFIED") {
    return "여러 단이나 표가 있으면 글 순서가 원본과 다를 수 있습니다. 원본과 대조해 확인해 주세요.";
  }
  return "그림 속 글자는 읽지 않았습니다. 스캔본이나 혼합 문서는 빠진 내용이 있을 수 있습니다.";
}
