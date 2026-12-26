import { isUuid } from "./application-response.ts";
import { parseAsciiInt } from "./application-trash-query.ts";

export type LetterGenerationListQuery = {
  page: number;
  size: number;
};

export const LETTER_GENERATION_LIST_DEFAULTS: LetterGenerationListQuery = {
  page: 0,
  size: 20,
};

const LIST_ALLOWED_KEYS = ["page", "size"] as const;
const UI_ALLOWED_KEYS = ["page"] as const;
const PAGE_MAX = 2147483647;
const LIST_SIZE_MAX = 100;

export type LetterGenerationQueryParse<T> =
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

export function parseLetterGenerationListQuery(
  params: URLSearchParams,
  defaults: LetterGenerationListQuery = LETTER_GENERATION_LIST_DEFAULTS,
): LetterGenerationQueryParse<LetterGenerationListQuery> {
  if (!collectUniqueKeys(params, LIST_ALLOWED_KEYS)) return { ok: false };
  const query = { ...defaults };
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

function searchParamsFromUi(raw: PageSearchParams): URLSearchParams | null {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) return null;
    params.append(key, value);
  }
  return params;
}

export function parseUiLetterGenerationListSearchParams(
  raw: PageSearchParams,
): LetterGenerationQueryParse<LetterGenerationListQuery> {
  const params = searchParamsFromUi(raw);
  if (!params || !collectUniqueKeys(params, UI_ALLOWED_KEYS)) return { ok: false };
  const query: LetterGenerationListQuery = { ...LETTER_GENERATION_LIST_DEFAULTS };
  if (params.has("page")) {
    const page = parseAsciiInt(params.get("page") ?? "", 0, PAGE_MAX);
    if (page === null) return { ok: false };
    query.page = page;
  }
  return { ok: true, query };
}

export function apiLetterGenerationSearch(query: LetterGenerationListQuery): string {
  return `page=${query.page}&size=${query.size}`;
}

export function apiLetterGenerationCapabilityPath(applicationId: string): string {
  return `/api/applications/${applicationId}/letter-generations/capability`;
}

export function apiLetterGenerationListPath(applicationId: string, query: LetterGenerationListQuery): string {
  return `/api/applications/${applicationId}/letter-generations?${apiLetterGenerationSearch(query)}`;
}

export function apiLetterGenerationCreatePath(applicationId: string): string {
  return `/api/applications/${applicationId}/letter-generations`;
}

export function apiLetterGenerationPath(applicationId: string, jobId: string): string {
  return `/api/applications/${applicationId}/letter-generations/${jobId}`;
}

export function apiLetterGenerationImportPath(applicationId: string, jobId: string): string {
  return `/api/applications/${applicationId}/letter-generations/${jobId}/import`;
}

export function uiLetterGenerationSearch(page: number, defaultPage = 0): string {
  return page === defaultPage ? "" : `page=${page}`;
}

export function letterGenerationListHref(applicationId: string, page = 0): string {
  const search = uiLetterGenerationSearch(page);
  return search
    ? `/applications/${applicationId}/letter-generations?${search}`
    : `/applications/${applicationId}/letter-generations`;
}

export function letterGenerationJobHref(applicationId: string, jobId: string): string {
  return `/applications/${applicationId}/letter-generations/${jobId}`;
}

function parseGenerationUrl(path: string): URL | null {
  try {
    const url = new URL(path, "http://generation.invalid");
    if (url.hash || url.username || url.password) return null;
    return url;
  } catch {
    return null;
  }
}

function generationPathIds(pathname: string): {
  applicationId: string;
  jobId: string | null;
  tail: "collection" | "capability" | "job" | "import";
} | null {
  const parts = pathname.split("/");
  if (parts.length < 5 || parts[0] !== "" || parts[1] !== "api" || parts[2] !== "applications"
    || parts[4] !== "letter-generations" || !isUuid(parts[3])) {
    return null;
  }
  if (parts.length === 5) return { applicationId: parts[3], jobId: null, tail: "collection" };
  if (parts.length === 6 && parts[5] === "capability") {
    return { applicationId: parts[3], jobId: null, tail: "capability" };
  }
  if (parts.length === 6 && isUuid(parts[5])) {
    return { applicationId: parts[3], jobId: parts[5], tail: "job" };
  }
  if (parts.length === 7 && isUuid(parts[5]) && parts[6] === "import") {
    return { applicationId: parts[3], jobId: parts[5], tail: "import" };
  }
  return null;
}

export function isCanonicalLetterGenerationListPath(path: string): boolean {
  const url = parseGenerationUrl(path);
  if (!url) return false;
  const ids = generationPathIds(url.pathname);
  if (!ids || ids.tail !== "collection") return false;
  const parsed = parseLetterGenerationListQuery(url.searchParams);
  return parsed.ok && apiLetterGenerationListPath(ids.applicationId, parsed.query) === path;
}

export function isLetterGenerationCapabilityPath(path: string): boolean {
  const url = parseGenerationUrl(path);
  if (!url || url.search) return false;
  const ids = generationPathIds(url.pathname);
  return !!ids && ids.tail === "capability"
    && apiLetterGenerationCapabilityPath(ids.applicationId) === path;
}

export function isLetterGenerationCreatePath(path: string): boolean {
  const url = parseGenerationUrl(path);
  if (!url || url.search) return false;
  const ids = generationPathIds(url.pathname);
  return !!ids && ids.tail === "collection" && apiLetterGenerationCreatePath(ids.applicationId) === path;
}

export function isLetterGenerationJobPath(path: string): boolean {
  const url = parseGenerationUrl(path);
  if (!url || url.search) return false;
  const ids = generationPathIds(url.pathname);
  return !!ids && ids.tail === "job" && ids.jobId !== null
    && apiLetterGenerationPath(ids.applicationId, ids.jobId) === path;
}

export function isLetterGenerationImportPath(path: string): boolean {
  const url = parseGenerationUrl(path);
  if (!url || url.search) return false;
  const ids = generationPathIds(url.pathname);
  return !!ids && ids.tail === "import" && ids.jobId !== null
    && apiLetterGenerationImportPath(ids.applicationId, ids.jobId) === path;
}

export function letterGenerationApplicationId(path: string): string | null {
  const url = parseGenerationUrl(path);
  if (!url) return null;
  return generationPathIds(url.pathname)?.applicationId ?? null;
}

export function letterGenerationJobId(path: string): string | null {
  const url = parseGenerationUrl(path);
  if (!url) return null;
  return generationPathIds(url.pathname)?.jobId ?? null;
}
