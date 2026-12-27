import { isUuid } from "./application-response.ts";
import { isSafeRevision } from "./application-edit-request.ts";
import { isDocumentKind, type DocumentKind } from "./document-response.ts";

export type LetterGenerationInputRequest = {
  kind: DocumentKind;
  documentVersionId: string;
  extractionId: string;
  reviewRevision: number;
};

export type ReviewedGenerationTransmission = {
  text: string;
  confirmed: true;
};

export type LetterGenerationCreateRequest = {
  requestId: string;
  applicationRevision: number;
  preparationRevision: number;
  inputs: LetterGenerationInputRequest[];
  incompleteSourceAcknowledged: true;
  externalTransmissionConfirmed: true;
  policyVersion: string;
  retryOf: string | null;
  possibleDuplicateCostAcknowledged: boolean;
  expectedProviderName?: string;
  expectedModelName?: string;
  reviewedTransmission?: ReviewedGenerationTransmission | null;
};

export type LetterGenerationImportRequest = {
  requestId: string;
};

const CREATE_KEYS = [
  "requestId", "applicationRevision", "preparationRevision", "inputs",
  "incompleteSourceAcknowledged", "externalTransmissionConfirmed", "policyVersion",
  "retryOf", "possibleDuplicateCostAcknowledged",
] as const;

const CREATE_KEYS_WITH_NAMES = [...CREATE_KEYS, "expectedProviderName", "expectedModelName"] as const;
const INPUT_KEYS = ["kind", "documentVersionId", "extractionId", "reviewRevision"] as const;
const IMPORT_KEYS = ["requestId"] as const;
export const MAX_POLICY_VERSION_LENGTH = 200;
export const MAX_EXPECTED_GENERATION_NAME_LENGTH = 64;
export const MAX_REVIEWED_TRANSMISSION_LENGTH = 60000;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function hasOwn(item: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(item, key);
}

function hasExactKeys(item: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(item);
  if (actual.length !== keys.length) return false;
  return keys.every(key => hasOwn(item, key));
}

function hasC0OrC1Control(value: string): boolean {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f || (code >= 0x80 && code <= 0x9f)) return true;
  }
  return false;
}

export function isExpectedGenerationName(value: unknown): value is string {
  return typeof value === "string" && value.trim() === value && value.length >= 1
    && value.length <= MAX_EXPECTED_GENERATION_NAME_LENGTH && !hasC0OrC1Control(value);
}

export function isReviewedGenerationTransmission(value: unknown): value is ReviewedGenerationTransmission {
  const review = asRecord(value);
  return !!review && hasExactKeys(review, ["text", "confirmed"]) && review.confirmed === true
    && typeof review.text === "string" && review.text.length >= 1
    && review.text.length <= MAX_REVIEWED_TRANSMISSION_LENGTH && !review.text.includes("\0");
}

function hasCreateRequestKeys(item: Record<string, unknown>): boolean {
  if (hasOwn(item, "reviewedTransmission")) {
    if (item.reviewedTransmission !== null && !isReviewedGenerationTransmission(item.reviewedTransmission)) {
      return false;
    }
    const legacy = { ...item };
    delete legacy.reviewedTransmission;
    return hasCreateRequestKeys(legacy);
  }
  const hasProvider = hasOwn(item, "expectedProviderName");
  const hasModel = hasOwn(item, "expectedModelName");
  if (hasProvider !== hasModel) return false;
  return hasProvider ? hasExactKeys(item, CREATE_KEYS_WITH_NAMES) : hasExactKeys(item, CREATE_KEYS);
}

export function isPolicyVersion(value: unknown): value is string {
  return typeof value === "string" && value.trim() === value && value.length >= 1
    && value.length <= MAX_POLICY_VERSION_LENGTH;
}

export function isLetterGenerationInputRequest(value: unknown): value is LetterGenerationInputRequest {
  const item = asRecord(value);
  if (!item || !hasExactKeys(item, INPUT_KEYS)) return false;
  return isDocumentKind(item.kind) && isUuid(item.documentVersionId) && isUuid(item.extractionId)
    && isSafeRevision(item.reviewRevision) && item.reviewRevision >= 1;
}

function uniqueGenerationInputs(inputs: LetterGenerationInputRequest[]): boolean {
  if (inputs.length !== 2) return false;
  const kinds = new Set(inputs.map(item => item.kind));
  const versions = new Set(inputs.map(item => item.documentVersionId));
  const extractions = new Set(inputs.map(item => item.extractionId));
  return kinds.has("RESUME") && kinds.has("COVER_LETTER") && kinds.size === 2
    && versions.size === 2 && extractions.size === 2;
}

export function isLetterGenerationCreateRequest(value: unknown): value is LetterGenerationCreateRequest {
  const item = asRecord(value);
  if (!item || !hasCreateRequestKeys(item)) return false;
  if (!isUuid(item.requestId) || !isSafeRevision(item.applicationRevision)
    || !isSafeRevision(item.preparationRevision) || !Array.isArray(item.inputs)
    || !item.inputs.every(isLetterGenerationInputRequest)
    || item.incompleteSourceAcknowledged !== true || item.externalTransmissionConfirmed !== true
    || !isPolicyVersion(item.policyVersion) || typeof item.possibleDuplicateCostAcknowledged !== "boolean") {
    return false;
  }
  if (item.retryOf !== null && !isUuid(item.retryOf)) return false;
  if (item.retryOf === item.requestId) return false;
  if (hasOwn(item, "expectedProviderName")
    && (!isExpectedGenerationName(item.expectedProviderName) || !isExpectedGenerationName(item.expectedModelName))) {
    return false;
  }
  return uniqueGenerationInputs(item.inputs as LetterGenerationInputRequest[]);
}

export function isLetterGenerationImportRequest(value: unknown): value is LetterGenerationImportRequest {
  const item = asRecord(value);
  if (!item || !hasExactKeys(item, IMPORT_KEYS)) return false;
  return isUuid(item.requestId);
}

export function letterGenerationCreatePayload(
  request: LetterGenerationCreateRequest,
): LetterGenerationCreateRequest | null {
  if (!isLetterGenerationCreateRequest(request)) return null;
  const payload: LetterGenerationCreateRequest = {
    requestId: request.requestId,
    applicationRevision: request.applicationRevision,
    preparationRevision: request.preparationRevision,
    inputs: request.inputs.map(item => ({
      kind: item.kind,
      documentVersionId: item.documentVersionId,
      extractionId: item.extractionId,
      reviewRevision: item.reviewRevision,
    })),
    incompleteSourceAcknowledged: true,
    externalTransmissionConfirmed: true,
    policyVersion: request.policyVersion,
    retryOf: request.retryOf,
    possibleDuplicateCostAcknowledged: request.possibleDuplicateCostAcknowledged,
  };
  if (request.expectedProviderName !== undefined && request.expectedModelName !== undefined) {
    payload.expectedProviderName = request.expectedProviderName;
    payload.expectedModelName = request.expectedModelName;
  }
  if (request.reviewedTransmission !== undefined) {
    payload.reviewedTransmission = request.reviewedTransmission === null
      ? null
      : { text: request.reviewedTransmission.text, confirmed: true };
  }
  return payload;
}

export function letterGenerationImportPayload(requestId: string): LetterGenerationImportRequest | null {
  return isUuid(requestId) ? { requestId } : null;
}

export function parseLetterGenerationJsonBody(text: string): unknown {
  if (text.trim().length === 0) return null;
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}
