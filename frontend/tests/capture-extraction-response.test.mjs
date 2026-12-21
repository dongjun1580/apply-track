import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CAPTURE_EXTRACTION_KIND, CAPTURE_EXTRACTION_PIPELINE, CAPTURE_OCR_ENGINE,
  isCaptureExtractionPage, isCaptureExtractionPreview, isCaptureExtractionView,
} from "../src/lib/capture-extraction-response.ts";
import { isExtractionView } from "../src/lib/document-extraction-response.ts";

const applicationId = "12345678-1234-1234-1234-123456789012";
const captureId = "22345678-1234-1234-1234-123456789012";
const extractionId = "32345678-1234-1234-1234-123456789012";
const fileId = "42345678-1234-1234-1234-123456789012";

const file = {
  id: fileId,
  originalName: "question.png",
  mediaType: "image/png",
  size: 2048,
  createdAt: "2026-12-20T01:00:00Z",
};

const queued = {
  id: extractionId,
  kind: CAPTURE_EXTRACTION_KIND,
  applicationId,
  captureId,
  file,
  status: "QUEUED",
  engine: CAPTURE_OCR_ENGINE,
  pipelineVersion: CAPTURE_EXTRACTION_PIPELINE,
  failureCode: null,
  retryOf: null,
  charCount: null,
  completeness: null,
  warnings: [],
  sourceHidden: false,
  revision: 0,
  createdAt: "2026-12-21T01:00:00Z",
  startedAt: null,
  finishedAt: null,
};

const succeeded = {
  ...queued,
  status: "SUCCEEDED",
  charCount: 1200,
  completeness: "UNVERIFIED",
  warnings: ["OCR_UNVERIFIED", "LAYOUT_UNVERIFIED"],
  startedAt: "2026-12-21T01:00:01Z",
  finishedAt: "2026-12-21T01:00:04Z",
};

test("accepts capture OCR views and rejects document extraction fields", () => {
  assert.equal(isCaptureExtractionView(queued, { applicationId, captureId, extractionId }), true);
  assert.equal(isCaptureExtractionView({ ...succeeded, sourceHidden: true }, { applicationId, captureId }), true);
  assert.equal(isCaptureExtractionView({ ...queued, extra: true }), false);
  assert.equal(isCaptureExtractionView({ ...queued, reviewed: false }), false);
  assert.equal(isCaptureExtractionView({ ...queued, documentId: applicationId }), false);
  assert.equal(isCaptureExtractionView({ ...queued, pageCount: null }), false);
  assert.equal(isCaptureExtractionView({ ...queued, kind: "DOCUMENT_TEXT" }), false);
  assert.equal(isExtractionView(queued), false);
  const missingHidden = { ...queued };
  delete missingHidden.sourceHidden;
  assert.equal(isCaptureExtractionView(missingHidden), false);
});

test("enforces capture status, warnings, and source hidden history pages", () => {
  assert.equal(isCaptureExtractionView(succeeded, { applicationId, captureId }), true);
  assert.equal(isCaptureExtractionView({ ...succeeded, warnings: ["OCR_UNVERIFIED"] }), false);
  assert.equal(isCaptureExtractionView({ ...succeeded, completeness: "VERIFIED" }), false);
  assert.equal(isCaptureExtractionView({
    ...queued, status: "FAILED", failureCode: "SOURCE_UNAVAILABLE",
    finishedAt: "2026-12-21T01:00:04Z",
  }), true);
  assert.equal(isCaptureExtractionView({
    ...queued, status: "FAILED", failureCode: "PDF_PROTECTED",
    finishedAt: "2026-12-21T01:00:04Z",
  }), false);
  assert.equal(isCaptureExtractionPage({
    items: [{ ...succeeded, sourceHidden: true }],
    page: 0, size: 20, totalElements: 1, totalPages: 1,
  }, { applicationId, captureId }), true);
  assert.equal(isCaptureExtractionPage({
    items: [succeeded],
    page: 0, size: 20, totalElements: 1, totalPages: 1,
  }, { applicationId, captureId: applicationId }), false);
});

test("accepts capture preview chunks and rejects document preview keys", () => {
  const preview = {
    extractionId,
    captureId,
    completeness: "UNVERIFIED",
    warnings: ["OCR_UNVERIFIED", "LAYOUT_UNVERIFIED"],
    items: [{ position: 1, text: "지원 동기" }],
    page: 0,
    size: 20,
    totalElements: 1,
    totalPages: 1,
  };
  assert.equal(isCaptureExtractionPreview(preview, {
    extractionId, captureId, page: 0, size: 20,
  }), true);
  assert.equal(isCaptureExtractionPreview({ ...preview, documentVersionId: captureId }, {
    extractionId, captureId, page: 0, size: 20,
  }), false);
  assert.equal(isCaptureExtractionPreview({
    ...preview, items: [{ position: 2, text: "지원 동기" }],
  }, { extractionId, captureId, page: 0, size: 20 }), false);
});
