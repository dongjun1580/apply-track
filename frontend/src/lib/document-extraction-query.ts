import { parseAsciiInt } from "./application-trash-query.ts";

export type ExtractionListQuery = {
  page: number;
  size: number;
};

export type ExtractionPreviewQuery = {
  page: number;
  size: number;
};

export const EXTRACTION_LIST_DEFAULTS: ExtractionListQuery = {
  page: 0,
  size: 20,
};

export const EXTRACTION_PREVIEW_DEFAULTS: ExtractionPreviewQuery = {
  page: 0,
  size: 20,
};

const LIST_ALLOWED_KEYS = ["page", "size"] as const;
const PREVIEW_ALLOWED_KEYS = ["page", "size"] as const;
const UI_ALLOWED_KEYS = ["page"] as const;
const PAGE_MAX = 2147483647;
const LIST_SIZE_MAX = 100;
const PREVIEW_SIZE_MAX = 50;
const UUID = "[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}";

export type ExtractionQueryParse<T> =
  | { ok: true; query: T }
  | { ok: false };

export type PageSearchParams = Record<string, string | string[] | undefined>;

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

function parsePageSizeQuery(
  params: URLSearchParams,
  defaults: { page: number; size: number },
  allowed: readonly string[],
  sizeMax: number,
): ExtractionQueryParse<{ page: number; size: number }> {
  if (!collectUniqueKeys(params, allowed)) return { ok: false };
  const query = { ...defaults };
  if (params.has("page")) {
    const page = parseAsciiInt(params.get("page") ?? "", 0, PAGE_MAX);
    if (page === null) return { ok: false };
    query.page = page;
  }
  if (params.has("size")) {
    const size = parseAsciiInt(params.get("size") ?? "", 1, sizeMax);
    if (size === null) return { ok: false };
    query.size = size;
  }
  return { ok: true, query };
}

export function parseExtractionListQuery(
  params: URLSearchParams,
  defaults: ExtractionListQuery = EXTRACTION_LIST_DEFAULTS,
): ExtractionQueryParse<ExtractionListQuery> {
  return parsePageSizeQuery(params, defaults, LIST_ALLOWED_KEYS, LIST_SIZE_MAX);
}

export function parseExtractionPreviewQuery(
  params: URLSearchParams,
  defaults: ExtractionPreviewQuery = EXTRACTION_PREVIEW_DEFAULTS,
): ExtractionQueryParse<ExtractionPreviewQuery> {
  return parsePageSizeQuery(params, defaults, PREVIEW_ALLOWED_KEYS, PREVIEW_SIZE_MAX);
}

function searchParamsFromUi(raw: PageSearchParams): URLSearchParams | null {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) return null;
    params.append(key, value);
  }
  return params;
}

export function parseUiExtractionListSearchParams(raw: PageSearchParams): ExtractionQueryParse<ExtractionListQuery> {
  const params = searchParamsFromUi(raw);
  if (!params || !collectUniqueKeys(params, UI_ALLOWED_KEYS)) return { ok: false };
  const query: ExtractionListQuery = { ...EXTRACTION_LIST_DEFAULTS };
  if (params.has("page")) {
    const page = parseAsciiInt(params.get("page") ?? "", 0, PAGE_MAX);
    if (page === null) return { ok: false };
    query.page = page;
  }
  return { ok: true, query };
}

export function parseUiExtractionPreviewSearchParams(
  raw: PageSearchParams,
): ExtractionQueryParse<ExtractionPreviewQuery> {
  const params = searchParamsFromUi(raw);
  if (!params || !collectUniqueKeys(params, UI_ALLOWED_KEYS)) return { ok: false };
  const query: ExtractionPreviewQuery = { ...EXTRACTION_PREVIEW_DEFAULTS };
  if (params.has("page")) {
    const page = parseAsciiInt(params.get("page") ?? "", 0, PAGE_MAX);
    if (page === null) return { ok: false };
    query.page = page;
  }
  return { ok: true, query };
}

export function apiExtractionSearch(query: { page: number; size: number }): string {
  return `page=${query.page}&size=${query.size}`;
}

export function apiExtractionListPath(versionId: string, query: ExtractionListQuery): string {
  return `/api/document-versions/${versionId}/extractions?${apiExtractionSearch(query)}`;
}

export function apiExtractionCreatePath(versionId: string): string {
  return `/api/document-versions/${versionId}/extractions`;
}

export function apiExtractionPath(extractionId: string): string {
  return `/api/extractions/${extractionId}`;
}

export function apiExtractionPreviewPath(extractionId: string, query: ExtractionPreviewQuery): string {
  return `/api/extractions/${extractionId}/preview?${apiExtractionSearch(query)}`;
}

export function apiExtractionReviewPath(extractionId: string): string {
  return `/api/extractions/${extractionId}/review`;
}

export function uiExtractionSearch(page: number, defaultPage = 0): string {
  return page === defaultPage ? "" : `page=${page}`;
}

export function extractionListHref(versionId: string, page = 0): string {
  const search = uiExtractionSearch(page);
  return search
    ? `/document-versions/${versionId}/extractions?${search}`
    : `/document-versions/${versionId}/extractions`;
}

export function extractionDetailHref(extractionId: string, page = 0): string {
  const search = uiExtractionSearch(page);
  return search ? `/extractions/${extractionId}?${search}` : `/extractions/${extractionId}`;
}

function canonicalPagedPath(
  path: string,
  pathnamePattern: RegExp,
  parse: (params: URLSearchParams) => ExtractionQueryParse<{ page: number; size: number }>,
  expected: (id: string, query: { page: number; size: number }) => string,
): boolean {
  const url = new URL(path, "http://extraction.invalid");
  if (url.hash) return false;
  const match = pathnamePattern.exec(url.pathname);
  if (!match) return false;
  const parsed = parse(url.searchParams);
  if (!parsed.ok) return false;
  return expected(match[1], parsed.query) === path;
}

export function isCanonicalExtractionListPath(path: string): boolean {
  return canonicalPagedPath(
    path,
    new RegExp(`^/api/document-versions/(${UUID})/extractions$`),
    parseExtractionListQuery,
    apiExtractionListPath,
  );
}

export function isCanonicalExtractionPreviewPath(path: string): boolean {
  return canonicalPagedPath(
    path,
    new RegExp(`^/api/extractions/(${UUID})/preview$`),
    parseExtractionPreviewQuery,
    apiExtractionPreviewPath,
  );
}

export function isExtractionCreatePath(path: string): boolean {
  return new RegExp(`^/api/document-versions/${UUID}/extractions$`).test(path);
}

export function isExtractionJobPath(path: string): boolean {
  return new RegExp(`^/api/extractions/${UUID}$`).test(path);
}

export function isExtractionReviewPath(path: string): boolean {
  return new RegExp(`^/api/extractions/${UUID}/review$`).test(path);
}
