import { isUuid } from "./application-response.ts";
import { isExtractionDateTime } from "./document-extraction-response.ts";
import { isPreparationFileInfo, type PreparationFileInfo } from "./preparation-response.ts";
export type CaptureHistoryItem = { captureId: string; position: number; file: PreparationFileInfo; sourceHidden: boolean; createdAt: string };
export type CaptureHistoryPage = { items: CaptureHistoryItem[]; page: number; size: number; totalElements: number; totalPages: number };
function exact(value: object, keys: string[]) { return Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)); }
export function isCaptureHistoryPage(value: unknown, expected: {page: number; size: number}): value is CaptureHistoryPage {
  if (!value || typeof value !== "object" || !exact(value, ["items","page","size","totalElements","totalPages"])) return false;
  const p = value as CaptureHistoryPage;
  if (p.page !== expected.page || p.size !== expected.size || !Number.isSafeInteger(p.page) || p.page < 0 || p.page > 2147483647 || !Number.isInteger(p.size) || p.size < 1 || p.size > 100 || !Number.isSafeInteger(p.totalElements) || p.totalElements < 0 || p.totalPages !== Math.ceil(p.totalElements/p.size) || !Array.isArray(p.items)) return false;
  if (p.items.length !== Math.min(p.size, Math.max(0, p.totalElements - p.page*p.size))) return false;
  const ids = new Set<string>();
  return p.items.every(i => {
    if (!i || typeof i !== "object" || !exact(i, ["captureId","position","file","sourceHidden","createdAt"]) || !isUuid(i.captureId) || ids.has(i.captureId) || !Number.isSafeInteger(i.position) || i.position < 1 || !isPreparationFileInfo(i.file) || typeof i.sourceHidden !== "boolean" || !isExtractionDateTime(i.createdAt)) return false;
    ids.add(i.captureId); return true;
  });
}
