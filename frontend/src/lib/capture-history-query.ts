import { isUuid } from "./application-response.ts";
import { parseAsciiInt } from "./application-trash-query.ts";
export function parseCaptureHistoryQuery(params: URLSearchParams) {
  const seen = new Set<string>();
  for (const key of params.keys()) {
    if (!["page", "size"].includes(key) || seen.has(key)) return { ok: false } as const;
    seen.add(key);
  }
  const page = params.has("page") ? parseAsciiInt(params.get("page")!, 0, 2147483647) : 0;
  const size = params.has("size") ? parseAsciiInt(params.get("size")!, 1, 100) : 20;
  if (page === null || size === null) return { ok: false } as const;
  return { ok: true, query: { page, size } } as const;
}
export function captureHistoryPath(id: string, query: {page: number; size: number}) {
  return `/api/applications/${id}/preparation/capture-history?page=${query.page}&size=${query.size}`;
}
export function isCanonicalCaptureHistoryPath(path: string) {
  const match = /^\/api\/applications\/([0-9a-fA-F-]{36})\/preparation\/capture-history\?page=(0|[1-9][0-9]*)&size=([1-9][0-9]*)$/.exec(path);
  return !!match && isUuid(match[1]) && Number(match[2]) <= 2147483647 && Number(match[3]) <= 100;
}
