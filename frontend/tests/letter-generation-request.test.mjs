import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isExpectedGenerationName, isLetterGenerationCreateRequest, isLetterGenerationImportRequest,
  isReviewedGenerationTransmission, letterGenerationCreatePayload, letterGenerationImportPayload,
  parseLetterGenerationJsonBody,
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

const namedCreate = {
  ...create,
  expectedProviderName: "stub",
  expectedModelName: "stub-model",
};

test("accepts exact generation create and import payloads", () => {
  assert.equal(isLetterGenerationCreateRequest(create), true);
  assert.deepEqual(letterGenerationCreatePayload(create), create);
  assert.equal(isLetterGenerationCreateRequest({ ...create, retryOf, possibleDuplicateCostAcknowledged: true }), true);
  assert.deepEqual(letterGenerationImportPayload(requestId), { requestId });
  assert.equal(isLetterGenerationImportRequest({ requestId }), true);
});

test("accepts bound provider and model names and keeps them when serializing", () => {
  assert.equal(isLetterGenerationCreateRequest(namedCreate), true);
  assert.deepEqual(letterGenerationCreatePayload(namedCreate), namedCreate);
  assert.equal(JSON.stringify(letterGenerationCreatePayload(namedCreate)).includes("expectedProviderName"), true);
  assert.equal(JSON.stringify(letterGenerationCreatePayload(create)).includes("expectedProviderName"), false);
  assert.equal(isExpectedGenerationName("a".repeat(64)), true);
  assert.equal(isExpectedGenerationName("제공자"), true);
});

test("rejects partial, null, control, untrimmed, and overlong expected names", () => {
  assert.equal(isLetterGenerationCreateRequest({ ...create, expectedProviderName: "stub" }), false);
  assert.equal(isLetterGenerationCreateRequest({ ...create, expectedModelName: "stub-model" }), false);
  assert.equal(isLetterGenerationCreateRequest({ ...namedCreate, expectedProviderName: null }), false);
  assert.equal(isLetterGenerationCreateRequest({ ...namedCreate, expectedModelName: null }), false);
  assert.equal(isLetterGenerationCreateRequest({ ...namedCreate, expectedProviderName: "" }), false);
  assert.equal(isLetterGenerationCreateRequest({ ...namedCreate, expectedModelName: " stub-model" }), false);
  assert.equal(isLetterGenerationCreateRequest({ ...namedCreate, expectedProviderName: "stub\u0000" }), false);
  assert.equal(isLetterGenerationCreateRequest({ ...namedCreate, expectedModelName: "stub\u001f" }), false);
  assert.equal(isLetterGenerationCreateRequest({ ...namedCreate, expectedProviderName: "stub\u007f" }), false);
  assert.equal(isLetterGenerationCreateRequest({ ...namedCreate, expectedModelName: "stub\u0080" }), false);
  assert.equal(isLetterGenerationCreateRequest({ ...namedCreate, expectedProviderName: "stub\u009f" }), false);
  assert.equal(isLetterGenerationCreateRequest({ ...namedCreate, expectedProviderName: "a".repeat(65) }), false);
  assert.equal(isLetterGenerationCreateRequest({ ...namedCreate, expectedModelName: 1 }), false);
  assert.equal(isLetterGenerationCreateRequest({ ...namedCreate, extra: true }), false);
  assert.equal(letterGenerationCreatePayload({ ...namedCreate, expectedProviderName: "stub\n" }), null);
});

test("keeps legacy create bodies and accepts reviewed transmission at the end", () => {
  const reviewed = {
    ...namedCreate,
    reviewedTransmission: { text: "검토한 전송 글", confirmed: true },
  };
  assert.equal(isLetterGenerationCreateRequest(create), true);
  assert.equal("reviewedTransmission" in letterGenerationCreatePayload(create), false);
  assert.equal(isLetterGenerationCreateRequest({ ...create, reviewedTransmission: null }), true);
  assert.equal(letterGenerationCreatePayload({ ...create, reviewedTransmission: null }).reviewedTransmission, null);
  assert.equal(isLetterGenerationCreateRequest(reviewed), true);
  assert.deepEqual(letterGenerationCreatePayload(reviewed).reviewedTransmission, reviewed.reviewedTransmission);
  assert.equal(JSON.stringify(letterGenerationCreatePayload(reviewed)).endsWith(
    `"reviewedTransmission":{"text":"검토한 전송 글","confirmed":true}}`,
  ), true);
  assert.equal(isReviewedGenerationTransmission({ text: "a".repeat(60000), confirmed: true }), true);
});

test("rejects unconfirmed, empty, oversized, nul, and extra reviewed transmission fields", () => {
  assert.equal(isLetterGenerationCreateRequest({
    ...namedCreate, reviewedTransmission: { text: "검토한 전송 글", confirmed: false },
  }), false);
  assert.equal(isLetterGenerationCreateRequest({
    ...namedCreate, reviewedTransmission: { text: "", confirmed: true },
  }), false);
  assert.equal(isLetterGenerationCreateRequest({
    ...namedCreate, reviewedTransmission: { text: "a".repeat(60001), confirmed: true },
  }), false);
  assert.equal(isLetterGenerationCreateRequest({
    ...namedCreate, reviewedTransmission: { text: "검토\u0000글", confirmed: true },
  }), false);
  assert.equal(isLetterGenerationCreateRequest({
    ...namedCreate, reviewedTransmission: { text: "검토한 전송 글", confirmed: true, extra: true },
  }), false);
  assert.equal(isLetterGenerationCreateRequest({
    ...namedCreate, reviewedTransmission: { text: "검토한 전송 글" },
  }), false);
  assert.equal(letterGenerationCreatePayload({
    ...namedCreate, reviewedTransmission: { text: "검토한 전송 글", confirmed: false },
  }), null);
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
