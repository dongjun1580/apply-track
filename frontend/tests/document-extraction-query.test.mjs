import { test } from "node:test";
import assert from "node:assert/strict";
import { URLSearchParams } from "node:url";
import {
  EXTRACTION_LIST_DEFAULTS, EXTRACTION_PREVIEW_DEFAULTS,
  apiExtractionCreatePath, apiExtractionListPath, apiExtractionPath, apiExtractionPreviewPath,
  apiExtractionReviewPath, extractionDetailHref, extractionListHref,
  isCanonicalExtractionListPath, isCanonicalExtractionPreviewPath,
  parseExtractionListQuery, parseExtractionPreviewQuery,
  parseUiExtractionListSearchParams, parseUiExtractionPreviewSearchParams,
} from "../src/lib/document-extraction-query.ts";

const versionId = "32345678-1234-1234-1234-123456789012";
const extractionId = "42345678-1234-1234-1234-123456789012";

function parseList(search) {
  return parseExtractionListQuery(new URLSearchParams(search), EXTRACTION_LIST_DEFAULTS);
}

function parsePreview(search) {
  return parseExtractionPreviewQuery(new URLSearchParams(search), EXTRACTION_PREVIEW_DEFAULTS);
}

test("defaults omitted extraction queries and builds canonical paths", () => {
  assert.deepEqual(parseList(""), { ok: true, query: EXTRACTION_LIST_DEFAULTS });
  assert.deepEqual(parsePreview(""), { ok: true, query: EXTRACTION_PREVIEW_DEFAULTS });
  assert.equal(apiExtractionListPath(versionId, EXTRACTION_LIST_DEFAULTS), `/api/document-versions/${versionId}/extractions?page=0&size=20`);
  assert.equal(apiExtractionCreatePath(versionId), `/api/document-versions/${versionId}/extractions`);
  assert.equal(apiExtractionPath(extractionId), `/api/extractions/${extractionId}`);
  assert.equal(apiExtractionPreviewPath(extractionId, EXTRACTION_PREVIEW_DEFAULTS), `/api/extractions/${extractionId}/preview?page=0&size=20`);
  assert.equal(apiExtractionReviewPath(extractionId), `/api/extractions/${extractionId}/review`);
  assert.equal(extractionListHref(versionId), `/document-versions/${versionId}/extractions`);
  assert.equal(extractionListHref(versionId, 2), `/document-versions/${versionId}/extractions?page=2`);
  assert.equal(extractionDetailHref(extractionId, 3), `/extractions/${extractionId}?page=3`);
  assert.equal(isCanonicalExtractionListPath(`/api/document-versions/${versionId}/extractions?page=0&size=20`), true);
  assert.equal(isCanonicalExtractionPreviewPath(`/api/extractions/${extractionId}/preview?page=1&size=20`), true);
});

test("rejects duplicate, empty, unknown, and out-of-range extraction queries", () => {
  for (const search of ["page=", "size=", "page=0&page=1", "page=0&ownerId=1", "page=-1", "size=0", "size=101", "page=01a", "page=2147483648"]) {
    assert.equal(parseList(search).ok, false, search);
  }
  assert.equal(parsePreview("size=51").ok, false);
  assert.equal(parsePreview("size=50").ok, true);
  assert.equal(parseUiExtractionListSearchParams({ page: ["0", "1"] }).ok, false);
  assert.equal(parseUiExtractionListSearchParams({ page: "0", size: "20" }).ok, false);
  assert.equal(parseUiExtractionPreviewSearchParams({ page: "2147483647" }).ok, true);
  assert.equal(isCanonicalExtractionListPath(`/api/document-versions/${versionId}/extractions?size=20&page=0`), false);
  assert.equal(isCanonicalExtractionPreviewPath(`/api/extractions/${extractionId}/preview`), false);
});
