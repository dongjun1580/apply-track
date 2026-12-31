export const SUBMISSION_STATUSES = ["ALL", "PREPARING", "SUBMITTED"] as const;
export const LIST_SORTS = ["NEWEST", "DEADLINE"] as const;
export const DEADLINE_FILTERS = ["ALL", "TODAY", "SOON", "CLOSED", "OPEN", "UNKNOWN"] as const;

export type SubmissionStatusFilter = typeof SUBMISSION_STATUSES[number];
export type ListSort = typeof LIST_SORTS[number];
export type DeadlineFilter = typeof DEADLINE_FILTERS[number];

export type ApplicationListQuery = {
  page: number;
  size: number;
  submissionStatus: SubmissionStatusFilter;
  sort: ListSort;
  deadline: DeadlineFilter;
  q?: string;
};

export const API_LIST_DEFAULTS: ApplicationListQuery = {
  page: 0,
  size: 20,
  submissionStatus: "ALL",
  sort: "NEWEST",
  deadline: "ALL",
};

export const UI_LIST_DEFAULTS: ApplicationListQuery = {
  page: 0,
  size: 20,
  submissionStatus: "PREPARING",
  sort: "DEADLINE",
  deadline: "ALL",
};

const ALLOWED_KEYS = ["page", "size", "submissionStatus", "sort", "deadline", "q"] as const;
const PAGE_MAX = 2147483647;

export type ListQueryParse =
  | { ok: true; query: ApplicationListQuery }
  | { ok: false };

export type PageSearchParams = Record<string, string | string[] | undefined>;

function isAllowedKey(value: string): value is typeof ALLOWED_KEYS[number] {
  return (ALLOWED_KEYS as readonly string[]).includes(value);
}

function parseAsciiInt(value: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) return null;
  return parsed;
}

function includesValue<T extends string>(allowed: readonly T[], value: string): value is T {
  return (allowed as readonly string[]).includes(value);
}

export function validListSearch(raw: string): boolean {
  for (const char of raw) {
    if (char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127) return false;
  }
  return Array.from(raw.trim()).length <= 100;
}

export function parseListQuery(params: URLSearchParams, defaults: ApplicationListQuery): ListQueryParse {
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (!isAllowedKey(key) || seen.has(key)) return { ok: false };
    seen.add(key);
  }
  const query: ApplicationListQuery = { ...defaults };
  const raw = params.get("q");
  if (raw !== null) {
    if (!raw.trim() || !validListSearch(raw)) return { ok: false };
    query.q = raw.trim();
  }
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
  if (params.has("submissionStatus")) {
    const value = params.get("submissionStatus") ?? "";
    if (!includesValue(SUBMISSION_STATUSES, value)) return { ok: false };
    query.submissionStatus = value;
  }
  if (params.has("sort")) {
    const value = params.get("sort") ?? "";
    if (!includesValue(LIST_SORTS, value)) return { ok: false };
    query.sort = value;
  }
  if (params.has("deadline")) {
    const value = params.get("deadline") ?? "";
    if (!includesValue(DEADLINE_FILTERS, value)) return { ok: false };
    query.deadline = value;
  }
  return { ok: true, query };
}

export function parseUiPageSearchParams(raw: PageSearchParams): ListQueryParse {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) return { ok: false };
    params.append(key, value);
  }
  return parseListQuery(params, UI_LIST_DEFAULTS);
}

export function apiListSearch(query: ApplicationListQuery): string {
  return `page=${query.page}&size=${query.size}&submissionStatus=${query.submissionStatus}&sort=${query.sort}&deadline=${query.deadline}`
    + (query.q ? "&" + new URLSearchParams({ q: query.q }).toString() : "");
}

export function apiListPath(query: ApplicationListQuery): string {
  return `/api/applications?${apiListSearch(query)}`;
}

export function uiListSearch(query: ApplicationListQuery): string {
  const parts: string[] = [];
  if (query.page !== UI_LIST_DEFAULTS.page) parts.push(`page=${query.page}`);
  if (query.size !== UI_LIST_DEFAULTS.size) parts.push(`size=${query.size}`);
  if (query.submissionStatus !== UI_LIST_DEFAULTS.submissionStatus) parts.push(`submissionStatus=${query.submissionStatus}`);
  if (query.sort !== UI_LIST_DEFAULTS.sort) parts.push(`sort=${query.sort}`);
  if (query.deadline !== UI_LIST_DEFAULTS.deadline) parts.push(`deadline=${query.deadline}`);
  if (query.q) parts.push(new URLSearchParams({ q: query.q }).toString());
  return parts.join("&");
}

export function applicationsHref(query: ApplicationListQuery): string {
  const search = uiListSearch(query);
  return search ? `/applications?${search}` : "/applications";
}

export function applicationDetailHref(id: string, query: ApplicationListQuery): string {
  const search = uiListSearch(query);
  return "/applications/" + id + (search ? "?" + search : "");
}

export function listReturnHref(raw: PageSearchParams): string {
  const parsed = parseUiPageSearchParams(raw);
  return applicationsHref(parsed.ok ? parsed.query : UI_LIST_DEFAULTS);
}

export function withListPage(query: ApplicationListQuery, page: number): ApplicationListQuery {
  return { ...query, page };
}

export function withListFilters(
  query: ApplicationListQuery,
  next: Partial<Pick<ApplicationListQuery, "submissionStatus" | "sort" | "deadline" | "size" | "q">>,
): ApplicationListQuery {
  return { ...query, ...next, page: 0 };
}

export function isCanonicalApiListPath(path: string): boolean {
  if (!path.startsWith("/api/applications?")) return false;
  const url = new URL(path, "http://list.invalid");
  if (url.pathname !== "/api/applications" || url.hash) return false;
  const parsed = parseListQuery(url.searchParams, API_LIST_DEFAULTS);
  return parsed.ok && apiListPath(parsed.query) === path;
}

// Child screens have independent paging keys. Carry only normalized list filters, never a return URL.
export function applicationNavigationHref(id: string, pathname: string, search: string, href: string): string {
  const detail = "/applications/" + id;
  const destination = href.split(/[?#]/, 1)[0];
  if (destination !== "/applications" && destination !== detail && !destination.startsWith(detail + "/")) return href;
  const params = new URLSearchParams(search);
  const nested = params.getAll("list");
  if (pathname !== detail && (nested.length !== 1 || !pathname.startsWith(detail + "/"))) return href;
  const parsed = parseListQuery(pathname === detail ? params : new URLSearchParams(nested[0]), UI_LIST_DEFAULTS);
  if (!parsed.ok) return href;
  const filters = uiListSearch(parsed.query);
  if (!filters) return href;
  const target = new URL(href, "http://app.invalid");
  if (destination === "/applications" || destination === detail) {
    target.search = filters;
  } else {
    target.searchParams.set("list", filters);
  }
  return target.pathname + target.search + target.hash;
}
