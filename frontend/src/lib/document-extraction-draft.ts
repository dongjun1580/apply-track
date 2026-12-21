import { isUuid } from "./application-response.ts";
import {
  extractionCreatePayload, type ExtractionCreateRequest,
} from "./document-extraction-request.ts";
import type { ExtractionStatus, ExtractionView } from "./document-extraction-response.ts";

export type ExtractionCreateAttempt = ExtractionCreateRequest & {
  documentVersionId: string;
};

export function nextExtractionCreateAttempt(
  previous: ExtractionCreateAttempt | null,
  documentVersionId: string,
  retryOf: string | null,
  createId: () => string,
): ExtractionCreateAttempt | null {
  if (!isUuid(documentVersionId)) return null;
  if (retryOf !== null && !isUuid(retryOf)) return null;
  const sameCommand = previous
    && previous.documentVersionId === documentVersionId
    && previous.retryOf === retryOf;
  const requestId = sameCommand ? previous.requestId : createId();
  const payload = extractionCreatePayload(requestId, retryOf);
  if (!payload) return null;
  return { ...payload, documentVersionId };
}

export function extractionCreateStateAfterLoad(options: {
  versionChanged: boolean;
  attempt: ExtractionCreateAttempt | null;
}): { attempt: ExtractionCreateAttempt | null } {
  if (options.versionChanged) return { attempt: null };
  return { attempt: options.attempt };
}

export function isConfirmedExtractionCreateFailure(status: number, code: unknown): boolean {
  if (status === 400 || status === 404) return true;
  if (status === 409 && (code === "REQUEST_CONFLICT" || code === "EXTRACTION_IN_PROGRESS" || code === "INVALID_RETRY")) {
    return true;
  }
  if (status === 429 && code === "EXTRACTION_RATE_LIMITED") return true;
  return false;
}

export function isExtractionCreateSuccessStatus(status: number): boolean {
  return status === 200 || status === 202;
}

export function extractionCreateReplayAccepted(view: ExtractionView, attempt: ExtractionCreateAttempt): boolean {
  return view.documentVersionId === attempt.documentVersionId && view.retryOf === attempt.retryOf;
}

export function shouldPollExtraction(status: ExtractionStatus | null): boolean {
  return status === "QUEUED" || status === "RUNNING";
}

export function shouldApplyExtractionFetch(options: {
  generation: number;
  currentGeneration: number;
  aborted: boolean;
}): boolean {
  return !options.aborted && options.generation === options.currentGeneration;
}

export function shouldApplyExtractionJobView(options: {
  generation: number;
  currentGeneration: number;
  aborted: boolean;
  incomingId: string;
  incomingRevision: number;
  currentId: string | null;
  currentRevision: number | null;
}): boolean {
  if (!shouldApplyExtractionFetch(options)) return false;
  return !(options.currentId === options.incomingId
    && options.currentRevision !== null
    && options.incomingRevision < options.currentRevision);
}

export function reviewCheckboxAfterUpdate(options: {
  previousJobId: string | null;
  nextJobId: string;
  previousChecked: boolean;
  reviewSucceeded: boolean;
  serverReviewed: boolean;
}): boolean {
  if (options.previousJobId !== options.nextJobId) return options.serverReviewed;
  if (options.reviewSucceeded || options.serverReviewed) return true;
  return options.previousChecked;
}

export function retryAllowed(view: ExtractionView | null): boolean {
  return view !== null && view.status === "FAILED";
}
