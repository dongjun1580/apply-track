import { isAsciiLongRevision, parseAsciiInt } from "./application-trash-query.ts";

export type PlanningListQuery = {
  page: number;
  size: number;
};

export type PlanningUiQuery = {
  schedulePage: number;
  taskPage: number;
};

export type UpcomingQuery = {
  size: number;
};

export const PLANNING_LIST_DEFAULTS: PlanningListQuery = {
  page: 0,
  size: 20,
};

export const PLANNING_UI_DEFAULTS: PlanningUiQuery = {
  schedulePage: 0,
  taskPage: 0,
};

export const UPCOMING_DEFAULTS: UpcomingQuery = {
  size: 5,
};

const LIST_ALLOWED_KEYS = ["page", "size"] as const;
const UI_ALLOWED_KEYS = ["schedulePage", "taskPage"] as const;
const UPCOMING_ALLOWED_KEYS = ["size"] as const;
const PAGE_MAX = 2147483647;

export type PlanningQueryParse =
  | { ok: true; query: PlanningListQuery }
  | { ok: false };

export type PlanningUiQueryParse =
  | { ok: true; query: PlanningUiQuery }
  | { ok: false };

export type UpcomingQueryParse =
  | { ok: true; query: UpcomingQuery }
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

export function parsePlanningListQuery(
  params: URLSearchParams,
  defaults: PlanningListQuery = PLANNING_LIST_DEFAULTS,
): PlanningQueryParse {
  if (!collectUniqueKeys(params, LIST_ALLOWED_KEYS)) return { ok: false };
  const query: PlanningListQuery = { ...defaults };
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

export function parseUpcomingQuery(
  params: URLSearchParams,
  defaults: UpcomingQuery = UPCOMING_DEFAULTS,
): UpcomingQueryParse {
  if (!collectUniqueKeys(params, UPCOMING_ALLOWED_KEYS)) return { ok: false };
  const query: UpcomingQuery = { ...defaults };
  if (params.has("size")) {
    const size = parseAsciiInt(params.get("size") ?? "", 1, 20);
    if (size === null) return { ok: false };
    query.size = size;
  }
  return { ok: true, query };
}

export function parseUiPlanningSearchParams(raw: PageSearchParams): PlanningUiQueryParse {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) return { ok: false };
    params.append(key, value);
  }
  if (!collectUniqueKeys(params, UI_ALLOWED_KEYS)) return { ok: false };
  const query: PlanningUiQuery = { ...PLANNING_UI_DEFAULTS };
  if (params.has("schedulePage")) {
    const page = parseAsciiInt(params.get("schedulePage") ?? "", 0, PAGE_MAX);
    if (page === null) return { ok: false };
    query.schedulePage = page;
  }
  if (params.has("taskPage")) {
    const page = parseAsciiInt(params.get("taskPage") ?? "", 0, PAGE_MAX);
    if (page === null) return { ok: false };
    query.taskPage = page;
  }
  return { ok: true, query };
}

export function apiPlanningSearch(query: PlanningListQuery): string {
  return `page=${query.page}&size=${query.size}`;
}

export function apiScheduleListPath(applicationId: string, query: PlanningListQuery): string {
  return `/api/applications/${applicationId}/schedules?${apiPlanningSearch(query)}`;
}

export function apiTaskListPath(applicationId: string, query: PlanningListQuery): string {
  return `/api/applications/${applicationId}/tasks?${apiPlanningSearch(query)}`;
}

export function apiScheduleCreatePath(applicationId: string): string {
  return `/api/applications/${applicationId}/schedules`;
}

export function apiTaskCreatePath(applicationId: string): string {
  return `/api/applications/${applicationId}/tasks`;
}

export function apiSchedulePath(applicationId: string, scheduleId: string): string {
  return `/api/applications/${applicationId}/schedules/${scheduleId}`;
}

export function apiTaskPath(applicationId: string, taskId: string): string {
  return `/api/applications/${applicationId}/tasks/${taskId}`;
}

export function apiScheduleDeletePath(applicationId: string, scheduleId: string, revision: string): string {
  return `/api/applications/${applicationId}/schedules/${scheduleId}?revision=${revision}`;
}

export function apiTaskDeletePath(applicationId: string, taskId: string, revision: string): string {
  return `/api/applications/${applicationId}/tasks/${taskId}?revision=${revision}`;
}

export function apiUpcomingPath(query: UpcomingQuery): string {
  return `/api/schedules/upcoming?size=${query.size}`;
}

export function uiPlanningSearch(query: PlanningUiQuery): string {
  const parts: string[] = [];
  if (query.schedulePage !== PLANNING_UI_DEFAULTS.schedulePage) parts.push(`schedulePage=${query.schedulePage}`);
  if (query.taskPage !== PLANNING_UI_DEFAULTS.taskPage) parts.push(`taskPage=${query.taskPage}`);
  return parts.join("&");
}

export function planningHref(applicationId: string, query: PlanningUiQuery): string {
  const search = uiPlanningSearch(query);
  return search ? `/applications/${applicationId}/planning?${search}` : `/applications/${applicationId}/planning`;
}

export function withSchedulePage(query: PlanningUiQuery, schedulePage: number): PlanningUiQuery {
  return { ...query, schedulePage };
}

export function withTaskPage(query: PlanningUiQuery, taskPage: number): PlanningUiQuery {
  return { ...query, taskPage };
}

function canonicalListPath(path: string, resource: "schedules" | "tasks"): boolean {
  const url = new URL(path, "http://planning.invalid");
  if (url.hash) return false;
  const match = new RegExp(
    `^/api/applications/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/${resource}$`,
  ).exec(url.pathname);
  if (!match) return false;
  const parsed = parsePlanningListQuery(url.searchParams, PLANNING_LIST_DEFAULTS);
  if (!parsed.ok) return false;
  const applicationId = url.pathname.split("/")[3];
  const expected = resource === "schedules"
    ? apiScheduleListPath(applicationId, parsed.query)
    : apiTaskListPath(applicationId, parsed.query);
  return expected === path;
}

export function isCanonicalScheduleListPath(path: string): boolean {
  return canonicalListPath(path, "schedules");
}

export function isCanonicalTaskListPath(path: string): boolean {
  return canonicalListPath(path, "tasks");
}

export function isCanonicalUpcomingPath(path: string): boolean {
  const url = new URL(path, "http://upcoming.invalid");
  if (url.hash || url.pathname !== "/api/schedules/upcoming") return false;
  const parsed = parseUpcomingQuery(url.searchParams, UPCOMING_DEFAULTS);
  return parsed.ok && apiUpcomingPath(parsed.query) === path;
}

export function parsePlanningRevisionQuery(params: URLSearchParams): string | null {
  const keys = [...params.keys()];
  if (keys.length !== 1 || keys[0] !== "revision") return null;
  const revision = params.get("revision");
  if (revision === null || params.getAll("revision").length !== 1) return null;
  return isAsciiLongRevision(revision) ? revision : null;
}
