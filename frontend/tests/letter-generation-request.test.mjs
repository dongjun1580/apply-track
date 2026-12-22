import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isLetterGenerationCreateRequest, isLetterGenerationImportRequest, letterGenerationCreatePayload,
  letterGenerationImportPayload, parseLetterGenerationJsonBody,
} from "../src/lib/letter-generation-request.ts";

const requestId = "12345678-1234-1234-1234-123456789012";
const resumeVersionId = "22345678-1234-1234-1234-123456789012";
const coverVersionId = "32345678-1234-1234-1234-123456789012";
const resumeExtractionId = "42345678-1234-1234-1234-123456789012";
const coverExtractionId = "52345678-1234-1234-1234-123456789012";
const retryOf = "62345678-1234-1234-1234-123456789012";

const create = {
  requestId,
  applicationRevision: 4,
  preparationRevision: 7,
  inputs: [
    { kind: "RESUME", documentVersionId: resumeVersionId, extractionId: resumeExtractionId, reviewRevision: 1 },
    { kind: "COVER_LETTER", documentVersionId: coverVersionId, extractionId: coverExtractionId, reviewRevision: 2 },
  ],
  incompleteSourceAcknowledged: true,
  externalTransmissionConfirmed: true,
  policyVersion: "policy-v1",
  retryOf: null,
  possibleDuplicateCostAcknowledged: false,
};

test("accepts exact generation create and import payloads", () => {
  assert.equal(isLetterGenerationCreateRequest(create), true);
  assert.deepEqual(letterGenerationCreatePayload(create), create);
  assert.equal(isLetterGenerationCreateRequest({ ...create, retryOf, possibleDuplicateCostAcknowledged: true }), true);
  assert.deepEqual(letterGenerationImportPayload(requestId), { requestId });
  assert.equal(isLetterGenerationImportRequest({ requestId }), true);
});

test("rejects missing consent, extra keys, one source, and invalid retry fields", () => {
  assert.equal(isLetterGenerationCreateRequest({ ...create, incompleteSourceAcknowledged: false }), false);
  assert.equal(isLetterGenerationCreateRequest({ ...create, externalTransmissionConfirmed: false }), false);
  assert.equal(isLetterGenerationCreateRequest({ ...create, extra: true }), false);
  assert.equal(isLetterGenerationCreateRequest({ ...create, inputs: [create.inputs[0]] }), false);
  assert.equal(isLetterGenerationCreateRequest({
    ...create,
    inputs: [create.inputs[0], { ...create.inputs[1], kind: "RESUME" }],
  }), false);
  assert.equal(isLetterGenerationCreateRequest({ ...create, retryOf: "bad" }), false);
  assert.equal(isLetterGenerationCreateRequest({ ...create, policyVersion: " policy-v1" }), false);
  assert.equal(isLetterGenerationImportRequest({ requestId, extra: true }), false);
  assert.equal(isLetterGenerationImportRequest({}), false);
  assert.equal(parseLetterGenerationJsonBody("{"), null);
  assert.equal(parseLetterGenerationJsonBody(""), null);
});
