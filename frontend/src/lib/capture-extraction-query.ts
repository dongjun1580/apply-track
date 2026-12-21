import { isUuid } from "./application-response.ts";
import { parseAsciiInt } from "./application-trash-query.ts";

export type CaptureExtractionListQuery = {
  captureId: string;
  page: number;
  size: number;
};

export type CaptureExtractionPreviewQuery = {
  page: number;
  size: number;
};

export const CAPTURE_EXTRACTION_LIST_DEFAULTS = {
  page: 0,
  size: 20,
} as const;

export const CAPTURE_EXTRACTION_PREVIEW_DEFAULTS: CaptureExtractionPreviewQuery = {
  page: 0,
  size: 20,
};

const LIST_ALLOWED_KEYS = ["captureId", "page", "size"] as const;
const PREVIEW_ALLOWED_KEYS = ["page", "size"] as const;
const PAGE_MAX = 2147483647;
const LIST_SIZE_MAX = 100;
const PREVIEW_SIZE_MAX = 50;
const UUID = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";

export type CaptureExtractionQueryParse<T> =
  | { ok: true; query: T }
  | { ok: false };

function isAllowedKey<T extends string>(allowed: readonly T[], value: string): value is T {
  return (allowed as readonly string[]).includes(value);
}

function collectUniqueKeys(params: URLSearchParams, allowed: readonly string[]): boolean {
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (!isAllowedKey(allowed, key) || seen.has(key)) return false;
    seen.add(key);
  }
  return true;
}

export function parseCaptureExtractionListQuery(
  params: URLSearchParams,
): CaptureExtractionQueryParse<CaptureExtractionListQuery> {
  if (!collectUniqueKeys(params, LIST_ALLOWED_KEYS)) return { ok: false };
  const captureId = params.get("captureId");
  if (!captureId || !isUuid(captureId)) return { ok: false };
  const query: CaptureExtractionListQuery = {
    captureId,
    page: CAPTURE_EXTRACTION_LIST_DEFAULTS.page,
    size: CAPTURE_EXTRACTION_LIST_DEFAULTS.size,
  };
  if (params.has("page")) {
    const page = parseAsciiInt(params.get("page") ?? "", 0, PAGE_MAX);
    if (page === null) return { ok: false };
    query.page = page;
  }
  if (params.has("size")) {
    const size = parseAsciiInt(params.get("size") ?? "", 1, LIST_SIZE_MAX);
    if (size === null) return { ok: false };
    query.size = size;
  }
  return { ok: true, query };
}

export function parseCaptureExtractionPreviewQuery(
  params: URLSearchParams,
  defaults: CaptureExtractionPreviewQuery = CAPTURE_EXTRACTION_PREVIEW_DEFAULTS,
): CaptureExtractionQueryParse<CaptureExtractionPreviewQuery> {
  if (!collectUniqueKeys(params, PREVIEW_ALLOWED_KEYS)) return { ok: false };
  const query = { ...defaults };
  if (params.has("page")) {
    const page = parseAsciiInt(params.get("page") ?? "", 0, PAGE_MAX);
    if (page === null) return { ok: false };
    query.page = page;
  }
  if (params.has("size")) {
    const size = parseAsciiInt(params.get("size") ?? "", 1, PREVIEW_SIZE_MAX);
    if (size === null) return { ok: false };
    query.size = size;
  }
  return { ok: true, query };
}

export function apiCaptureExtractionSearch(query: { page: number; size: number }): string {
  return `page=${query.page}&size=${query.size}`;
}

export function apiCaptureExtractionListPath(applicationId: string, query: CaptureExtractionListQuery): string {
  return `/api/applications/${applicationId}/preparation/extractions?captureId=${query.captureId}&${apiCaptureExtractionSearch(query)}`;
}

export function apiCaptureExtractionCreatePath(applicationId: string, captureId: string): string {
  return `/api/applications/${applicationId}/preparation/captures/${captureId}/extractions`;
}

export function apiCaptureExtractionPath(applicationId: string, extractionId: string): string {
  return `/api/applications/${applicationId}/preparation/extractions/${extractionId}`;
}

export function apiCaptureExtractionPreviewPath(
  applicationId: string,
  extractionId: string,
  query: CaptureExtractionPreviewQuery,
): string {
  return `/api/applications/${applicationId}/preparation/extractions/${extractionId}/preview?${apiCaptureExtractionSearch(query)}`;
}

function canonicalPagedPath(
  path: string,
  pathnamePattern: RegExp,
  parse: (params: URLSearchParams) => CaptureExtractionQueryParse<{ page: number; size: number }>,
  expected: (match: RegExpExecArray, query: { page: number; size: number }) => string,
): boolean {
  const url = new URL(path, "http://capture-extraction.invalid");
  if (url.hash) return false;
  const match = pathnamePattern.exec(url.pathname);
  if (!match) return false;
  const parsed = parse(url.searchParams);
  if (!parsed.ok) return false;
  return expected(match, parsed.query) === path;
}

export function isCanonicalCaptureExtractionListPath(path: string): boolean {
  const url = new URL(path, "http://capture-extraction.invalid");
  if (url.hash) return false;
  const match = new RegExp(`^/api/applications/(${UUID})/preparation/extractions$`).exec(url.pathname);
  if (!match) return false;
  const parsed = parseCaptureExtractionListQuery(url.searchParams);
  if (!parsed.ok) return false;
  return apiCaptureExtractionListPath(match[1], parsed.query) === path;
}

export function isCanonicalCaptureExtractionPreviewPath(path: string): boolean {
  return canonicalPagedPath(
    path,
    new RegExp(`^/api/applications/(${UUID})/preparation/extractions/(${UUID})/preview$`),
    parseCaptureExtractionPreviewQuery,
    (match, query) => apiCaptureExtractionPreviewPath(match[1], match[2], query),
  );
}

export function isCaptureExtractionCreatePath(path: string): boolean {
  return new RegExp(`^/api/applications/${UUID}/preparation/captures/${UUID}/extractions$`).test(path);
}

export function isCaptureExtractionJobPath(path: string): boolean {
  return new RegExp(`^/api/applications/${UUID}/preparation/extractions/${UUID}$`).test(path);
}
