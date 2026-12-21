import { isAsciiLongRevision, parseAsciiInt } from "./application-trash-query.ts";

export type StageListQuery = {
  page: number;
  size: number;
};

export const STAGE_LIST_DEFAULTS: StageListQuery = {
  page: 0,
  size: 20,
};

const ALLOWED_KEYS = ["page", "size"] as const;
const PAGE_MAX = 2147483647;

export type StageQueryParse =
  | { ok: true; query: StageListQuery }
  | { ok: false };

export type PageSearchParams = Record<string, string | string[] | undefined>;

function isAllowedKey(value: string): value is typeof ALLOWED_KEYS[number] {
  return (ALLOWED_KEYS as readonly string[]).includes(value);
}

export function parseStageQuery(
  params: URLSearchParams,
  defaults: StageListQuery = STAGE_LIST_DEFAULTS,
): StageQueryParse {
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (!isAllowedKey(key) || seen.has(key)) return { ok: false };
    seen.add(key);
  }
  const query: StageListQuery = { ...defaults };
  if (params.has("page")) {
    const page = parseAsciiInt(params.get("page") ?? "", 0, PAGE_MAX);
    if (page === null) return { ok: false };
    query.page = page;
  }
  if (params.has("size")) {
    const size = parseAsciiInt(params.get("size") ?? "", 1, 100);
    if (size === null) return { ok: false };
    query.size = size;
  }
  return { ok: true, query };
}

export function parseUiStageSearchParams(raw: PageSearchParams): StageQueryParse {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) return { ok: false };
    params.append(key, value);
  }
  return parseStageQuery(params, STAGE_LIST_DEFAULTS);
}

export function apiStageSearch(query: StageListQuery): string {
  return `page=${query.page}&size=${query.size}`;
}

export function apiStageListPath(applicationId: string, query: StageListQuery): string {
  return `/api/applications/${applicationId}/stages?${apiStageSearch(query)}`;
}

export function apiProgressPath(applicationId: string): string {
  return `/api/applications/${applicationId}/progress`;
}

export function apiStageCreatePath(applicationId: string): string {
  return `/api/applications/${applicationId}/stages`;
}

export function apiStagePath(applicationId: string, stageId: string): string {
  return `/api/applications/${applicationId}/stages/${stageId}`;
}

export function apiStageDeletePath(applicationId: string, stageId: string, revision: string): string {
  return `/api/applications/${applicationId}/stages/${stageId}?revision=${revision}`;
}

export function uiStageSearch(query: StageListQuery): string {
  const parts: string[] = [];
  if (query.page !== STAGE_LIST_DEFAULTS.page) parts.push(`page=${query.page}`);
  if (query.size !== STAGE_LIST_DEFAULTS.size) parts.push(`size=${query.size}`);
  return parts.join("&");
}

export function progressHref(applicationId: string, query: StageListQuery): string {
  const search = uiStageSearch(query);
  return search ? `/applications/${applicationId}/progress?${search}` : `/applications/${applicationId}/progress`;
}

export function withStagePage(query: StageListQuery, page: number): StageListQuery {
  return { ...query, page };
}

export function isCanonicalStageListPath(path: string): boolean {
  const url = new URL(path, "http://stages.invalid");
  if (url.hash) return false;
  const match = /^\/api\/applications\/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}\/stages$/.exec(url.pathname);
  if (!match) return false;
  const parsed = parseStageQuery(url.searchParams, STAGE_LIST_DEFAULTS);
  if (!parsed.ok) return false;
  const applicationId = url.pathname.split("/")[3];
  return apiStageListPath(applicationId, parsed.query) === path;
}

export function parseStageRevisionQuery(params: URLSearchParams): string | null {
  const keys = [...params.keys()];
  if (keys.length !== 1 || keys[0] !== "revision") return null;
  const revision = params.get("revision");
  if (revision === null || params.getAll("revision").length !== 1) return null;
  return isAsciiLongRevision(revision) ? revision : null;
}
