export type ApplicationTrashQuery = {
  page: number;
  size: number;
};

export const TRASH_LIST_DEFAULTS: ApplicationTrashQuery = {
  page: 0,
  size: 20,
};

const ALLOWED_KEYS = ["page", "size"] as const;
const PAGE_MAX = 2147483647;
const LONG_MAX = BigInt("9223372036854775807");

export type TrashQueryParse =
  | { ok: true; query: ApplicationTrashQuery }
  | { ok: false };

export type PageSearchParams = Record<string, string | string[] | undefined>;

function isAllowedKey(value: string): value is typeof ALLOWED_KEYS[number] {
  return (ALLOWED_KEYS as readonly string[]).includes(value);
}

export function parseAsciiInt(value: string, min: number, max: number): number | null {
  if (!/^\d+$/.test(value)) return null;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < min || parsed > max) return null;
  return parsed;
}

export function isAsciiLongRevision(value: string): boolean {
  if (!/^\d+$/.test(value)) return false;
  try {
    const parsed = BigInt(value);
    return parsed >= BigInt(0) && parsed <= LONG_MAX;
  } catch {
    return false;
  }
}

export function parseTrashQuery(params: URLSearchParams, defaults: ApplicationTrashQuery = TRASH_LIST_DEFAULTS): TrashQueryParse {
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (!isAllowedKey(key) || seen.has(key)) return { ok: false };
    seen.add(key);
  }
  const query: ApplicationTrashQuery = { ...defaults };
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

export function parseUiTrashSearchParams(raw: PageSearchParams): TrashQueryParse {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(raw)) {
    if (value === undefined) continue;
    if (Array.isArray(value)) return { ok: false };
    params.append(key, value);
  }
  return parseTrashQuery(params, TRASH_LIST_DEFAULTS);
}

export function apiTrashSearch(query: ApplicationTrashQuery): string {
  return `page=${query.page}&size=${query.size}`;
}

export function apiTrashPath(query: ApplicationTrashQuery): string {
  return `/api/applications/trash?${apiTrashSearch(query)}`;
}

export function uiTrashSearch(query: ApplicationTrashQuery): string {
  const parts: string[] = [];
  if (query.page !== TRASH_LIST_DEFAULTS.page) parts.push(`page=${query.page}`);
  if (query.size !== TRASH_LIST_DEFAULTS.size) parts.push(`size=${query.size}`);
  return parts.join("&");
}

export function trashHref(query: ApplicationTrashQuery): string {
  const search = uiTrashSearch(query);
  return search ? `/applications/trash?${search}` : "/applications/trash";
}

export function withTrashPage(query: ApplicationTrashQuery, page: number): ApplicationTrashQuery {
  return { ...query, page };
}

export function isCanonicalTrashListPath(path: string): boolean {
  if (!path.startsWith("/api/applications/trash?")) return false;
  const url = new URL(path, "http://trash.invalid");
  if (url.pathname !== "/api/applications/trash" || url.hash) return false;
  const parsed = parseTrashQuery(url.searchParams, TRASH_LIST_DEFAULTS);
  return parsed.ok && apiTrashPath(parsed.query) === path;
}

export function parseTrashRevisionQuery(params: URLSearchParams): string | null {
  const keys = [...params.keys()];
  if (keys.length !== 1 || keys[0] !== "revision") return null;
  const revision = params.get("revision");
  if (revision === null || params.getAll("revision").length !== 1) return null;
  return isAsciiLongRevision(revision) ? revision : null;
}

export function applicationTrashDeletePath(id: string, revision: string): string {
  return `/api/applications/${id}?revision=${revision}`;
}
