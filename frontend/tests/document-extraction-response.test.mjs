import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DOCX_ENGINE, EXTRACTION_KIND, EXTRACTION_PIPELINE, PDF_ENGINE,
  extractionFailureLabel, isExtractionPage, isExtractionPreview,
  isExtractionView, isPreviewChunkText,
} from "../src/lib/document-extraction-response.ts";

const fileId = "12345678-1234-1234-1234-123456789012";
const documentId = "22345678-1234-1234-1234-123456789012";
const versionId = "32345678-1234-1234-1234-123456789012";
const extractionId = "42345678-1234-1234-1234-123456789012";
const retryOf = "52345678-1234-1234-1234-123456789012";

const pdfFile = {
  id: fileId,
  originalName: "resume.pdf",
  mediaType: "application/pdf",
  size: 2048,
  createdAt: "2026-12-20T01:00:00Z",
};

const queued = {
  id: extractionId,
  kind: EXTRACTION_KIND,
  documentId,
  documentVersionId: versionId,
  versionNo: 2,
  file: pdfFile,
  status: "QUEUED",
  engine: PDF_ENGINE,
  pipelineVersion: EXTRACTION_PIPELINE,
  failureCode: null,
  retryOf: null,
  charCount: null,
  pageCount: null,
  completeness: null,
  warnings: [],
  reviewed: false,
  revision: 0,
  reviewedAt: null,
  createdAt: "2026-12-21T01:00:00Z",
  startedAt: null,
  finishedAt: null,
};

const succeeded = {
  ...queued,
  status: "SUCCEEDED",
  charCount: 1200,
  pageCount: 2,
  completeness: "UNVERIFIED",
  warnings: ["LAYOUT_UNVERIFIED", "OCR_NOT_PERFORMED"],
  startedAt: "2026-12-21T01:00:01Z",
  finishedAt: "2026-12-21T01:00:04Z",
};

test("requires every nullable extraction key and rejects unknown JSON fields", () => {
  assert.equal(isExtractionView(queued, { documentVersionId: versionId, extractionId }), true);
  const missingRetry = { ...queued };
  delete missingRetry.retryOf;
  assert.equal(isExtractionView(missingRetry), false);
  const missingStarted = { ...queued };
  delete missingStarted.startedAt;
  assert.equal(isExtractionView(missingStarted), false);
  assert.equal(isExtractionView({ ...queued, extra: true }), false);
  assert.equal(isExtractionView({ ...queued, retryOf: extractionId }), false);
  assert.equal(isExtractionView({ ...queued, charCount: 1.5 }), false);
  assert.equal(isExtractionView({ ...queued, revision: Number.MAX_SAFE_INTEGER + 1 }), false);
});

test("enforces status consistency, known warnings, and unverified success", () => {
  assert.equal(isExtractionView(succeeded, { documentVersionId: versionId }), true);
  assert.equal(isExtractionView({ ...succeeded, completeness: "VERIFIED" }), false);
  assert.equal(isExtractionView({ ...succeeded, warnings: ["LAYOUT_UNVERIFIED"] }), false);
  assert.equal(isExtractionView({ ...succeeded, warnings: ["LAYOUT_UNVERIFIED", "OCR_NOT_PERFORMED", "OTHER"] }), false);
  assert.equal(isExtractionView({ ...queued, status: "RUNNING", startedAt: null }), false);
  assert.equal(isExtractionView({
    ...queued, status: "FAILED", failureCode: "NO_EXTRACTABLE_TEXT",
    finishedAt: "2026-12-21T01:00:04Z",
  }), true);
  assert.equal(isExtractionView({
    ...queued, status: "FAILED", failureCode: "FILE_UNAVAILABLE",
    startedAt: "2026-12-21T01:00:01Z", finishedAt: "2026-12-21T01:00:04Z",
  }), true);
  assert.equal(isExtractionView({
    ...queued, status: "FAILED", failureCode: "INTERNAL_ERROR",
    startedAt: "2026-12-21T01:00:01Z", finishedAt: "2026-12-21T01:00:04Z",
  }), true);
  assert.equal(isExtractionView({
    ...queued, status: "FAILED", failureCode: "NOT_A_REAL_CODE",
    finishedAt: "2026-12-21T01:00:04Z",
  }), false);
  assert.equal(isExtractionView({
    ...succeeded, status: "FAILED", failureCode: "PARSE_FAILED",
  }), false);
  assert.equal(isExtractionView({
    ...succeeded, reviewed: true, revision: 1, reviewedAt: "2026-12-21T01:10:00Z",
  }), true);
  assert.equal(isExtractionView({ ...succeeded, reviewed: true, revision: 1, reviewedAt: null }), false);
  const docx = {
    ...succeeded,
    engine: DOCX_ENGINE,
    pageCount: null,
    file: { ...pdfFile, originalName: "letter.docx", mediaType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" },
  };
  assert.equal(isExtractionView(docx), true);
  assert.equal(isExtractionView({ ...docx, pageCount: 1 }), false);
  assert.equal(extractionFailureLabel("TIMEOUT").includes("시간"), true);
  assert.equal(extractionFailureLabel("FILE_UNAVAILABLE").includes("원본"), true);
  assert.equal(extractionFailureLabel("INTERNAL_ERROR").includes("다시 시도"), true);
});

test("accepts list pages for the exact version and rejects mixed jobs", () => {
  const page = { items: [queued], page: 0, size: 20, totalElements: 1, totalPages: 1 };
  assert.equal(isExtractionPage(page, versionId), true);
  assert.equal(isExtractionPage({ ...page, extra: 1 }, versionId), false);
  assert.equal(isExtractionPage({ ...page, items: [{ ...queued, documentVersionId: retryOf }] }, versionId), false);
  assert.equal(isExtractionPage({ items: [], page: 0, size: 20, totalElements: 0, totalPages: 0 }, versionId), true);
});

test("validates preview chunks, positions, and unverified warnings", () => {
  const preview = {
    extractionId,
    documentVersionId: versionId,
    completeness: "UNVERIFIED",
    warnings: ["OCR_NOT_PERFORMED", "LAYOUT_UNVERIFIED"],
    items: [{ position: 1, text: "이력서 본문" }, { position: 2, text: "다음 부분" }],
    page: 0,
    size: 20,
    totalElements: 2,
    totalPages: 1,
  };
  const expected = { extractionId, documentVersionId: versionId, page: 0, size: 20 };
  assert.equal(isExtractionPreview(preview, expected), true);
  assert.equal(isExtractionPreview({ ...preview, items: [{ position: 2, text: "건너뜀" }] }, expected), false);
  assert.equal(isExtractionPreview({ ...preview, completeness: "VERIFIED" }, expected), false);
  assert.equal(isExtractionPreview({ ...preview, extra: true }, expected), false);
  assert.equal(isPreviewChunkText("a".repeat(2000)), true);
  assert.equal(isPreviewChunkText("a".repeat(2001)), false);
  assert.equal(isPreviewChunkText("\uD800"), false);
});
