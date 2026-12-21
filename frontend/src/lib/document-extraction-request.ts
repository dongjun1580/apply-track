import { isUuid } from "./application-response.ts";
import { isSafeRevision } from "./application-edit-request.ts";

export type ExtractionCreateRequest = {
  requestId: string;
  retryOf: string | null;
};

export type ExtractionReviewRequest = {
  revision: number;
  reviewed: true;
};

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function hasExactKeys(item: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(item);
  if (actual.length !== keys.length) return false;
  return keys.every(key => Object.prototype.hasOwnProperty.call(item, key));
}

export function extractionCreatePayload(requestId: string, retryOf: string | null): ExtractionCreateRequest | null {
  if (!isUuid(requestId)) return null;
  if (retryOf !== null && !isUuid(retryOf)) return null;
  return { requestId, retryOf };
}

export function extractionReviewPayload(revision: number): ExtractionReviewRequest | null {
  if (!isSafeRevision(revision)) return null;
  return { revision, reviewed: true };
}

export function isExtractionCreateRequest(value: unknown): value is ExtractionCreateRequest {
  const item = asRecord(value);
  if (!item) return false;
  const keys = Object.keys(item);
  if (keys.length === 1 && keys[0] === "requestId") {
    return isUuid(item.requestId);
  }
  if (!hasExactKeys(item, ["requestId", "retryOf"])) return false;
  return isUuid(item.requestId) && (item.retryOf === null || isUuid(item.retryOf));
}

export function normalizeExtractionCreateRequest(value: unknown): ExtractionCreateRequest | null {
  if (!isExtractionCreateRequest(value)) return null;
  const item = value as Record<string, unknown>;
  const retryOf = Object.prototype.hasOwnProperty.call(item, "retryOf")
    ? (item.retryOf as string | null)
    : null;
  return extractionCreatePayload(item.requestId as string, retryOf);
}

export function isExtractionReviewRequest(value: unknown): value is ExtractionReviewRequest {
  const item = asRecord(value);
  if (!item || !hasExactKeys(item, ["revision", "reviewed"])) return false;
  return isSafeRevision(item.revision) && item.reviewed === true;
}

export function parseExtractionJsonBody(text: string): unknown {
  if (text.trim().length === 0) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}
