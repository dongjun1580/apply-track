import { test } from "node:test";
import assert from "node:assert/strict";
import { URLSearchParams } from "node:url";
import {
  CAPTURE_EXTRACTION_LIST_DEFAULTS, CAPTURE_EXTRACTION_PREVIEW_DEFAULTS,
  apiCaptureExtractionCreatePath, apiCaptureExtractionListPath, apiCaptureExtractionPath,
  apiCaptureExtractionPreviewPath, isCanonicalCaptureExtractionListPath,
  isCanonicalCaptureExtractionPreviewPath, parseCaptureExtractionListQuery,
  parseCaptureExtractionPreviewQuery,
} from "../src/lib/capture-extraction-query.ts";

const applicationId = "12345678-1234-1234-1234-123456789012";
const captureId = "22345678-1234-1234-1234-123456789012";
const extractionId = "32345678-1234-1234-1234-123456789012";

test("requires captureId and builds canonical capture extraction paths", () => {
  assert.deepEqual(parseCaptureExtractionListQuery(new URLSearchParams(`captureId=${captureId}`)), {
    ok: true,
    query: { captureId, page: 0, size: 20 },
  });
  assert.equal(parseCaptureExtractionListQuery(new URLSearchParams("")).ok, false);
  assert.equal(apiCaptureExtractionListPath(applicationId, {
    captureId, ...CAPTURE_EXTRACTION_LIST_DEFAULTS,
  }), `/api/applications/${applicationId}/preparation/extractions?captureId=${captureId}&page=0&size=20`);
  assert.equal(
    apiCaptureExtractionCreatePath(applicationId, captureId),
    `/api/applications/${applicationId}/preparation/captures/${captureId}/extractions`,
  );
  assert.equal(
    apiCaptureExtractionPath(applicationId, extractionId),
    `/api/applications/${applicationId}/preparation/extractions/${extractionId}`,
  );
  assert.equal(
    apiCaptureExtractionPreviewPath(applicationId, extractionId, CAPTURE_EXTRACTION_PREVIEW_DEFAULTS),
    `/api/applications/${applicationId}/preparation/extractions/${extractionId}/preview?page=0&size=20`,
  );
  assert.equal(isCanonicalCaptureExtractionListPath(
    `/api/applications/${applicationId}/preparation/extractions?captureId=${captureId}&page=0&size=20`,
  ), true);
  assert.equal(isCanonicalCaptureExtractionPreviewPath(
    `/api/applications/${applicationId}/preparation/extractions/${extractionId}/preview?page=1&size=20`,
  ), true);
});

test("rejects duplicate, unknown, and out-of-range capture extraction queries", () => {
  for (const search of [
    `captureId=${captureId}&page=`,
    `captureId=${captureId}&captureId=${captureId}`,
    `captureId=${captureId}&ownerId=1`,
    `captureId=not-a-uuid`,
    `captureId=${captureId}&size=0`,
    `captureId=${captureId}&size=101`,
  ]) {
    assert.equal(parseCaptureExtractionListQuery(new URLSearchParams(search)).ok, false, search);
  }
  assert.equal(parseCaptureExtractionPreviewQuery(new URLSearchParams("size=51")).ok, false);
  assert.equal(parseCaptureExtractionPreviewQuery(new URLSearchParams("size=50")).ok, true);
  assert.equal(isCanonicalCaptureExtractionListPath(
    `/api/applications/${applicationId}/preparation/extractions?page=0&size=20&captureId=${captureId}`,
  ), false);
  assert.equal(isCanonicalCaptureExtractionPreviewPath(
    `/api/applications/${applicationId}/preparation/extractions/${extractionId}/preview`,
  ), false);
});
