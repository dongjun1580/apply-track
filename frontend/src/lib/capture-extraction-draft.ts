import { isUuid } from "./application-response.ts";
import {
  captureExtractionCreatePayload, type CaptureExtractionCreateRequest,
} from "./capture-extraction-request.ts";
import type { CaptureExtractionStatus, CaptureExtractionView } from "./capture-extraction-response.ts";
import { emptyQuestionDraft, type QuestionDraft } from "./preparation-request.ts";
import { MAX_PROMPT_LENGTH, MAX_QUESTIONS } from "./preparation-response.ts";

export type CaptureExtractionCreateAttempt = CaptureExtractionCreateRequest & {
  applicationId: string;
  captureId: string;
};

export type AddOcrPromptResult =
  | { ok: true; drafts: QuestionDraft[]; questionId: string }
  | { ok: false; reason: "EMPTY" | "TOO_LONG" | "LIMIT" | "READONLY" };

export function nextCaptureExtractionCreateAttempt(
  previous: CaptureExtractionCreateAttempt | null,
  applicationId: string,
  captureId: string,
  retryOf: string | null,
  createId: () => string,
): CaptureExtractionCreateAttempt | null {
  if (!isUuid(applicationId) || !isUuid(captureId)) return null;
  if (retryOf !== null && !isUuid(retryOf)) return null;
  const sameCommand = previous
    && previous.applicationId === applicationId
    && previous.captureId === captureId
    && previous.retryOf === retryOf;
  const requestId = sameCommand ? previous.requestId : createId();
  const payload = captureExtractionCreatePayload(requestId, retryOf);
  if (!payload) return null;
  return { ...payload, applicationId, captureId };
}

export function captureExtractionCreateStateAfterLoad(options: {
  sourceChanged: boolean;
  attempt: CaptureExtractionCreateAttempt | null;
}): { attempt: CaptureExtractionCreateAttempt | null } {
  if (options.sourceChanged) return { attempt: null };
  return { attempt: options.attempt };
}

export function isConfirmedCaptureExtractionCreateFailure(status: number, code: unknown): boolean {
  if (status === 400 || status === 404 || status === 413) return true;
  if (status === 409 && (
    code === "REQUEST_CONFLICT" || code === "EXTRACTION_IN_PROGRESS" || code === "INVALID_RETRY"
    || code === "PREPARATION_CLOSED"
  )) {
    return true;
  }
  if (status === 429 && code === "EXTRACTION_RATE_LIMITED") return true;
  return false;
}

export function isCaptureExtractionCreateSuccessStatus(status: number): boolean {
  return status === 200 || status === 202;
}

export function captureExtractionCreateReplayAccepted(
  view: CaptureExtractionView,
  attempt: CaptureExtractionCreateAttempt,
): boolean {
  return view.applicationId === attempt.applicationId
    && view.captureId === attempt.captureId
    && view.retryOf === attempt.retryOf;
}

export function shouldPollCaptureExtraction(status: CaptureExtractionStatus | null): boolean {
  return status === "QUEUED" || status === "RUNNING";
}

export function shouldApplyCaptureExtractionFetch(options: {
  generation: number;
  currentGeneration: number;
  aborted: boolean;
}): boolean {
  return !options.aborted && options.generation === options.currentGeneration;
}

export function captureRetryAllowed(
  view: CaptureExtractionView | null,
  options: { preparing: boolean; available: boolean },
): boolean {
  return view !== null && view.status === "FAILED" && options.preparing && options.available && !view.sourceHidden;
}

export function canRequestCaptureOcr(options: {
  preparing: boolean;
  available: boolean;
  sourceHidden?: boolean;
}): boolean {
  return options.preparing && options.available && options.sourceHidden !== true;
}

export function addOcrPromptToDrafts(
  drafts: QuestionDraft[],
  raw: string,
  createId: () => string,
  options?: { readonly?: boolean },
): AddOcrPromptResult {
  if (options?.readonly) return { ok: false, reason: "READONLY" };
  if (raw.length > MAX_PROMPT_LENGTH) return { ok: false, reason: "TOO_LONG" };
  const prompt = raw.trim();
  if (prompt.length < 1) return { ok: false, reason: "EMPTY" };
  if (prompt.length > MAX_PROMPT_LENGTH) return { ok: false, reason: "TOO_LONG" };
  if (drafts.length >= MAX_QUESTIONS) return { ok: false, reason: "LIMIT" };
  const questionId = createId();
  const next = emptyQuestionDraft(questionId);
  next.prompt = prompt;
  return { ok: true, drafts: [...drafts, next], questionId };
}

export function keepQuestionDraftsOnCapturePoll<T>(drafts: T, _polled: unknown): T {
  return drafts;
}
