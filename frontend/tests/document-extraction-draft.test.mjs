import { test } from "node:test";
import assert from "node:assert/strict";
import {
  extractionCreateReplayAccepted, extractionCreateStateAfterLoad, isConfirmedExtractionCreateFailure,
  isExtractionCreateSuccessStatus, nextExtractionCreateAttempt, retryAllowed,
  reviewCheckboxAfterUpdate, shouldApplyExtractionFetch, shouldApplyExtractionJobView, shouldPollExtraction,
} from "../src/lib/document-extraction-draft.ts";
import { EXTRACTION_KIND, EXTRACTION_PIPELINE, PDF_ENGINE } from "../src/lib/document-extraction-response.ts";

const versionId = "32345678-1234-1234-1234-123456789012";
const otherVersionId = "62345678-1234-1234-1234-123456789012";
const requestId = "12345678-1234-1234-1234-123456789012";
const nextRequestId = "22345678-1234-1234-1234-123456789012";
const failedId = "42345678-1234-1234-1234-123456789012";
const retryJobId = "52345678-1234-1234-1234-123456789012";

const failedJob = {
  id: failedId,
  kind: EXTRACTION_KIND,
  documentId: "22345678-1234-1234-1234-123456789012",
  documentVersionId: versionId,
  versionNo: 1,
  file: {
    id: "12345678-1234-1234-1234-123456789099",
    originalName: "resume.pdf",
    mediaType: "application/pdf",
    size: 2048,
    createdAt: "2026-12-20T01:00:00Z",
  },
  status: "FAILED",
  engine: PDF_ENGINE,
  pipelineVersion: EXTRACTION_PIPELINE,
  failureCode: "TIMEOUT",
  retryOf: null,
  charCount: null,
  pageCount: null,
  completeness: null,
  warnings: [],
  reviewed: false,
  revision: 0,
  reviewedAt: null,
  createdAt: "2026-12-21T01:00:00Z",
  startedAt: "2026-12-21T01:00:01Z",
  finishedAt: "2026-12-21T01:00:04Z",
};

test("keeps the same create key across unknown failure and reload until the command settles", () => {
  const first = nextExtractionCreateAttempt(null, versionId, null, () => requestId);
  assert.equal(first?.requestId, requestId);
  const retry = nextExtractionCreateAttempt(first, versionId, null, () => nextRequestId);
  assert.equal(retry?.requestId, requestId);
  const kept = extractionCreateStateAfterLoad({ versionChanged: false, attempt: first });
  assert.equal(kept.attempt?.requestId, requestId);
  const changed = extractionCreateStateAfterLoad({ versionChanged: true, attempt: first });
  assert.equal(changed.attempt, null);
  const other = nextExtractionCreateAttempt(first, otherVersionId, null, () => nextRequestId);
  assert.equal(other?.requestId, nextRequestId);
});

test("issues one retry key per failed command and preserves it across button repeats", () => {
  assert.equal(retryAllowed(failedJob), true);
  assert.equal(retryAllowed({ ...failedJob, status: "SUCCEEDED" }), false);
  const first = nextExtractionCreateAttempt(null, versionId, failedId, () => requestId);
  assert.equal(first?.retryOf, failedId);
  const again = nextExtractionCreateAttempt(first, versionId, failedId, () => nextRequestId);
  assert.equal(again?.requestId, requestId);
  const replay = {
    ...failedJob,
    id: retryJobId,
    status: "RUNNING",
    failureCode: null,
    retryOf: failedId,
    startedAt: "2026-12-21T01:01:00Z",
    finishedAt: null,
  };
  assert.equal(extractionCreateReplayAccepted(replay, first), true);
  assert.equal(isExtractionCreateSuccessStatus(202), true);
  assert.equal(isExtractionCreateSuccessStatus(200), true);
  assert.equal(isConfirmedExtractionCreateFailure(409, "INVALID_RETRY"), true);
  assert.equal(isConfirmedExtractionCreateFailure(503, "EXTRACTION_UNAVAILABLE"), false);
  assert.equal(isConfirmedExtractionCreateFailure(502, "BACKEND_UNAVAILABLE"), false);
});

test("polls only unfinished jobs and ignores stale generations after await", () => {
  assert.equal(shouldPollExtraction("QUEUED"), true);
  assert.equal(shouldPollExtraction("RUNNING"), true);
  assert.equal(shouldPollExtraction("SUCCEEDED"), false);
  assert.equal(shouldPollExtraction("FAILED"), false);
  assert.equal(shouldApplyExtractionFetch({ generation: 2, currentGeneration: 2, aborted: false }), true);
  assert.equal(shouldApplyExtractionFetch({ generation: 2, currentGeneration: 3, aborted: false }), false);
  assert.equal(shouldApplyExtractionFetch({ generation: 2, currentGeneration: 2, aborted: true }), false);
});

test("does not replace a newer reviewed revision with a late unreviewed job response", () => {
  assert.equal(shouldApplyExtractionJobView({
    generation: 4, currentGeneration: 4, aborted: false,
    incomingId: failedId, incomingRevision: 0, currentId: failedId, currentRevision: 1,
  }), false);
  assert.equal(shouldApplyExtractionJobView({
    generation: 4, currentGeneration: 4, aborted: false,
    incomingId: failedId, incomingRevision: 1, currentId: failedId, currentRevision: 0,
  }), true);
  assert.equal(shouldApplyExtractionJobView({
    generation: 4, currentGeneration: 5, aborted: false,
    incomingId: failedId, incomingRevision: 0, currentId: failedId, currentRevision: 1,
  }), false);
  assert.equal(retryAllowed({ ...failedJob, failureCode: "FILE_UNAVAILABLE" }), true);
  assert.equal(retryAllowed({ ...failedJob, failureCode: "INTERNAL_ERROR" }), true);
});

test("keeps the review checkbox across poll and page changes unless the job changes or review succeeds", () => {
  assert.equal(reviewCheckboxAfterUpdate({
    previousJobId: failedId, nextJobId: failedId, previousChecked: true, reviewSucceeded: false, serverReviewed: false,
  }), true);
  assert.equal(reviewCheckboxAfterUpdate({
    previousJobId: failedId, nextJobId: retryJobId, previousChecked: true, reviewSucceeded: false, serverReviewed: false,
  }), false);
  assert.equal(reviewCheckboxAfterUpdate({
    previousJobId: failedId, nextJobId: failedId, previousChecked: true, reviewSucceeded: true, serverReviewed: true,
  }), true);
  assert.equal(reviewCheckboxAfterUpdate({
    previousJobId: null, nextJobId: failedId, previousChecked: false, reviewSucceeded: false, serverReviewed: true,
  }), true);
});
