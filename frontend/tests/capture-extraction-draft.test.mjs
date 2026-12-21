import { test } from "node:test";
import assert from "node:assert/strict";
import {
  addOcrPromptToDrafts, canRequestCaptureOcr, captureExtractionCreateReplayAccepted,
  captureExtractionCreateStateAfterLoad, captureRetryAllowed, isCaptureExtractionCreateSuccessStatus,
  isConfirmedCaptureExtractionCreateFailure, keepQuestionDraftsOnCapturePoll,
  nextCaptureExtractionCreateAttempt, shouldApplyCaptureExtractionFetch, shouldPollCaptureExtraction,
} from "../src/lib/capture-extraction-draft.ts";
import {
  CAPTURE_EXTRACTION_KIND, CAPTURE_EXTRACTION_PIPELINE, CAPTURE_OCR_ENGINE,
} from "../src/lib/capture-extraction-response.ts";
import { emptyQuestionDraft } from "../src/lib/preparation-request.ts";
import { isQuestionDraftDirty } from "../src/lib/preparation-draft.ts";

const applicationId = "12345678-1234-1234-1234-123456789012";
const captureId = "22345678-1234-1234-1234-123456789012";
const otherCaptureId = "62345678-1234-1234-1234-123456789012";
const requestId = "32345678-1234-1234-1234-123456789012";
const nextRequestId = "42345678-1234-1234-1234-123456789012";
const failedId = "52345678-1234-1234-1234-123456789012";
const questionId = "72345678-1234-1234-1234-123456789012";
const addedId = "82345678-1234-1234-1234-123456789012";

const failedJob = {
  id: failedId,
  kind: CAPTURE_EXTRACTION_KIND,
  applicationId,
  captureId,
  file: {
    id: "12345678-1234-1234-1234-123456789099",
    originalName: "question.png",
    mediaType: "image/png",
    size: 2048,
    createdAt: "2026-12-20T01:00:00Z",
  },
  status: "FAILED",
  engine: CAPTURE_OCR_ENGINE,
  pipelineVersion: CAPTURE_EXTRACTION_PIPELINE,
  failureCode: "TIMEOUT",
  retryOf: null,
  charCount: null,
  completeness: null,
  warnings: [],
  sourceHidden: false,
  revision: 0,
  createdAt: "2026-12-21T01:00:00Z",
  startedAt: "2026-12-21T01:00:01Z",
  finishedAt: "2026-12-21T01:00:04Z",
};

test("keeps the same capture create key across unknown failure until the command settles", () => {
  const first = nextCaptureExtractionCreateAttempt(null, applicationId, captureId, null, () => requestId);
  assert.equal(first?.requestId, requestId);
  const retry = nextCaptureExtractionCreateAttempt(first, applicationId, captureId, null, () => nextRequestId);
  assert.equal(retry?.requestId, requestId);
  const kept = captureExtractionCreateStateAfterLoad({ sourceChanged: false, attempt: first });
  assert.equal(kept.attempt?.requestId, requestId);
  const changed = captureExtractionCreateStateAfterLoad({ sourceChanged: true, attempt: first });
  assert.equal(changed.attempt, null);
  const other = nextCaptureExtractionCreateAttempt(first, applicationId, otherCaptureId, null, () => nextRequestId);
  assert.equal(other?.requestId, nextRequestId);
  assert.equal(isConfirmedCaptureExtractionCreateFailure(503, "EXTRACTION_UNAVAILABLE"), false);
  assert.equal(isConfirmedCaptureExtractionCreateFailure(502, "BACKEND_UNAVAILABLE"), false);
  assert.equal(isConfirmedCaptureExtractionCreateFailure(409, "INVALID_RETRY"), true);
  assert.equal(isCaptureExtractionCreateSuccessStatus(202), true);
  assert.equal(isCaptureExtractionCreateSuccessStatus(200), true);
});

test("adds OCR text only to a new local question draft without overwriting edits", () => {
  const existing = { ...emptyQuestionDraft(questionId), prompt: "직접 고친 문항", confirmed: false };
  const added = addOcrPromptToDrafts([existing], "  지원 동기를 작성해 주세요.  ", () => addedId);
  assert.equal(added.ok, true);
  if (!added.ok) return;
  assert.equal(added.drafts.length, 2);
  assert.equal(added.drafts[0].prompt, "직접 고친 문항");
  assert.equal(added.drafts[1].id, addedId);
  assert.equal(added.drafts[1].prompt, "지원 동기를 작성해 주세요.");
  assert.equal(added.drafts[1].confirmed, false);
  assert.equal(added.drafts[1].limitValue, null);
  assert.equal(added.drafts[1].limitUnit, "UNKNOWN");
  assert.equal(added.drafts[1].spacePolicy, "UNKNOWN");
  const tooLong = "가".repeat(5001);
  const rejected = addOcrPromptToDrafts([existing], tooLong, () => addedId);
  assert.equal(rejected.ok, false);
  if (rejected.ok) return;
  assert.equal(rejected.reason, "TOO_LONG");
  assert.equal(tooLong.length, 5001);
  const full = Array.from({ length: 30 }, (_, index) => emptyQuestionDraft(
    `00000000-0000-0000-0000-${String(index + 1).padStart(12, "0")}`,
  ));
  assert.equal(addOcrPromptToDrafts(full, "추가 문항", () => addedId).ok, false);
  assert.equal(addOcrPromptToDrafts([existing], "새 문항", () => addedId, { readonly: true }).ok, false);
});

test("does not let late OCR polling replace a dirty question draft", () => {
  const saved = [{
    id: questionId, position: 1, prompt: "지원 동기", limitValue: null,
    limitUnit: "UNKNOWN", spacePolicy: "UNKNOWN", confirmed: true,
  }];
  const dirty = [{ ...emptyQuestionDraft(questionId), prompt: "작성 중인 문항", confirmed: false }];
  assert.equal(isQuestionDraftDirty(dirty, saved), true);
  const kept = keepQuestionDraftsOnCapturePoll(dirty, { status: "SUCCEEDED", charCount: 12 });
  assert.equal(kept[0].prompt, "작성 중인 문항");
  assert.equal(shouldPollCaptureExtraction("QUEUED"), true);
  assert.equal(shouldPollCaptureExtraction("SUCCEEDED"), false);
  assert.equal(shouldApplyCaptureExtractionFetch({ generation: 2, currentGeneration: 3, aborted: false }), false);
  assert.equal(canRequestCaptureOcr({ preparing: true, available: true }), true);
  assert.equal(canRequestCaptureOcr({ preparing: false, available: true }), false);
  assert.equal(canRequestCaptureOcr({ preparing: true, available: false }), false);
  assert.equal(captureRetryAllowed(failedJob, { preparing: true, available: true }), true);
  assert.equal(captureRetryAllowed({ ...failedJob, sourceHidden: true }, { preparing: true, available: true }), false);
  const replay = { ...failedJob, id: nextRequestId, status: "RUNNING", failureCode: null, retryOf: failedId,
    startedAt: "2026-12-21T01:01:00Z", finishedAt: null };
  const attempt = nextCaptureExtractionCreateAttempt(null, applicationId, captureId, failedId, () => requestId);
  assert.equal(captureExtractionCreateReplayAccepted(replay, attempt), true);
});
