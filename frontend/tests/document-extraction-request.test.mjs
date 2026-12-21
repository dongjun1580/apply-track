import { test } from "node:test";
import assert from "node:assert/strict";
import {
  extractionCreatePayload, extractionReviewPayload, isExtractionCreateRequest,
  isExtractionReviewRequest, normalizeExtractionCreateRequest, parseExtractionJsonBody,
} from "../src/lib/document-extraction-request.ts";

const requestId = "12345678-1234-1234-1234-123456789012";
const retryOf = "22345678-1234-1234-1234-123456789012";

test("accepts create and review payloads and rejects unknown JSON keys", () => {
  assert.deepEqual(extractionCreatePayload(requestId, null), { requestId, retryOf: null });
  assert.deepEqual(extractionCreatePayload(requestId, retryOf), { requestId, retryOf });
  assert.equal(extractionCreatePayload("not-a-uuid", null), null);
  assert.equal(isExtractionCreateRequest({ requestId, retryOf: null }), true);
  assert.equal(isExtractionCreateRequest({ requestId }), true);
  assert.deepEqual(normalizeExtractionCreateRequest({ requestId }), { requestId, retryOf: null });
  assert.equal(isExtractionCreateRequest({ requestId, retryOf, extra: true }), false);
  assert.equal(isExtractionCreateRequest({ requestId, retryOf: "bad" }), false);
  assert.deepEqual(extractionReviewPayload(0), { revision: 0, reviewed: true });
  assert.equal(isExtractionReviewRequest({ revision: 1, reviewed: true }), true);
  assert.equal(isExtractionReviewRequest({ revision: 1, reviewed: false }), false);
  assert.equal(isExtractionReviewRequest({ revision: 1, reviewed: true, extra: 1 }), false);
  assert.equal(isExtractionReviewRequest({ revision: 1.5, reviewed: true }), false);
  assert.equal(parseExtractionJsonBody("{"), null);
  assert.equal(parseExtractionJsonBody(""), null);
});
