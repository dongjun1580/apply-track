import { isUuid } from "./application-response.ts";
import { isSafeRevision } from "./application-edit-request.ts";
import { isDocumentKind, type DocumentKind } from "./document-response.ts";

export type LetterGenerationInputRequest = {
  kind: DocumentKind;
  documentVersionId: string;
  extractionId: string;
  reviewRevision: number;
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
};

export type LetterGenerationImportRequest = {
  requestId: string;
};

const CREATE_KEYS = [
  "requestId", "applicationRevision", "preparationRevision", "inputs",
  "incompleteSourceAcknowledged", "externalTransmissionConfirmed", "policyVersion",
  "retryOf", "possibleDuplicateCostAcknowledged",
] as const;

const INPUT_KEYS = ["kind", "documentVersionId", "extractionId", "reviewRevision"] as const;
const IMPORT_KEYS = ["requestId"] as const;
export const MAX_POLICY_VERSION_LENGTH = 200;

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function hasExactKeys(item: Record<string, unknown>, keys: readonly string[]): boolean {
  const actual = Object.keys(item);
  if (actual.length !== keys.length) return false;
  return keys.every(key => Object.prototype.hasOwnProperty.call(item, key));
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
  if (!item || !hasExactKeys(item, CREATE_KEYS)) return false;
  if (!isUuid(item.requestId) || !isSafeRevision(item.applicationRevision)
    || !isSafeRevision(item.preparationRevision) || !Array.isArray(item.inputs)
    || !item.inputs.every(isLetterGenerationInputRequest)
    || item.incompleteSourceAcknowledged !== true || item.externalTransmissionConfirmed !== true
    || !isPolicyVersion(item.policyVersion) || typeof item.possibleDuplicateCostAcknowledged !== "boolean") {
    return false;
  }
  if (item.retryOf !== null && !isUuid(item.retryOf)) return false;
  if (item.retryOf === item.requestId) return false;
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
  return isLetterGenerationCreateRequest(request) ? {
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
  } : null;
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
