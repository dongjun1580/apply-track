import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildLetterGenerationCreateRequest, canImportLetterGeneration, canRetryLetterGeneration, canStartLetterGeneration,
  currentGenerationConsentTarget, generationBlockedReason, generationInputsFromSelection,
  isConfirmedLetterGenerationCreateFailure, isLetterGenerationPolicyChanged, nextLetterGenerationCreateAttempt,
  nextLetterGenerationImportAttempt, providerUnavailableBanner, reviewedExtractionsForVersion,
  selectedGenerationSources, shouldApplyLetterGenerationFetch,
} from "../src/lib/letter-generation-draft.ts";

const applicationId = "12345678-1234-1234-1234-123456789012";
const questionId = "22345678-1234-1234-1234-123456789012";
const resumeVersionId = "32345678-1234-1234-1234-123456789012";
const coverVersionId = "42345678-1234-1234-1234-123456789012";
const resumeExtractionId = "52345678-1234-1234-1234-123456789012";
const coverExtractionId = "62345678-1234-1234-1234-123456789012";

const file = {
  id: "72345678-1234-1234-1234-123456789012",
  originalName: "resume.pdf",
  mediaType: "application/pdf",
  size: 2048,
  createdAt: "2026-12-21T01:00:00Z",
};
const application = {
  id: applicationId, companyName: "테스트회사", postingTitle: "백엔드",
  deadline: { kind: "OPEN" }, submissionStatus: "PREPARING", submittedOn: null, revision: 4,
  sourceUrl: null, jobDescription: "서버", qualifications: null, memo: null, submittedPosting: null,
};
const preparation = {
  applicationId, submissionStatus: "PREPARING", revision: 7, automaticExtractionAvailable: false,
  captures: [],
  questions: [{
    id: questionId, position: 1, prompt: "지원 동기", limitValue: null, limitUnit: "UNKNOWN",
    spacePolicy: "UNKNOWN", confirmed: true,
  }],
};
const sources = {
  applicationId, submissionStatus: "PREPARING", revision: 7,
  sources: [
    {
      kind: "RESUME", documentId: "82345678-1234-1234-1234-123456789012", documentVersionId: resumeVersionId,
      versionNo: 1, documentTitle: "기본 이력서", inLibrary: true, file,
    },
    {
      kind: "COVER_LETTER", documentId: "92345678-1234-1234-1234-123456789012", documentVersionId: coverVersionId,
      versionNo: 1, documentTitle: "기본 자기소개서", inLibrary: true,
      file: { ...file, id: "a2345678-1234-1234-1234-123456789012", originalName: "cover.pdf" },
    },
  ],
};
const resumeExtraction = {
  id: resumeExtractionId, documentVersionId: resumeVersionId, status: "SUCCEEDED", reviewed: true, revision: 1,
};
const coverExtraction = {
  id: coverExtractionId, documentVersionId: coverVersionId, status: "SUCCEEDED", reviewed: true, revision: 2,
};
const capability = { available: true, policyVersion: "policy-v1", providerName: "stub", modelName: "stub-model" };

test("requires both sources, confirmed questions, reviewed extractions, and available capability", () => {
  assert.equal(selectedGenerationSources(sources)?.resume.documentVersionId, resumeVersionId);
  assert.equal(reviewedExtractionsForVersion([
    resumeExtraction,
    { ...resumeExtraction, id: coverExtractionId, reviewed: false },
  ], resumeVersionId).length, 1);
  assert.equal(generationBlockedReason({
    application, preparation, sources, capability, resumeExtraction, coverLetterExtraction: coverExtraction,
  }), null);
  assert.equal(generationBlockedReason({
    application, preparation, sources: { ...sources, sources: [sources.sources[0]] }, capability,
    resumeExtraction, coverLetterExtraction: coverExtraction,
  })?.includes("모두 선택"), true);
  assert.equal(canStartLetterGeneration({
    application, preparation, sources, capability: { ...capability, available: false, policyVersion: null, providerName: null, modelName: null },
    resumeExtraction, coverLetterExtraction: coverExtraction, unresolvedCreate: false,
  }), false);
  assert.equal(canStartLetterGeneration({
    application, preparation, sources, capability: { ...capability, available: false },
    resumeExtraction, coverLetterExtraction: coverExtraction, unresolvedCreate: true,
  }), true);
  assert.equal(providerUnavailableBanner({
    available: false, policyVersion: null, providerName: null, modelName: null,
  })?.includes("준비되지 않았습니다"), true);
  assert.equal(providerUnavailableBanner(capability), null);
  assert.equal(generationBlockedReason({
    application, preparation, sources: { ...sources, sources: [sources.sources[0]] },
    capability: { available: false, policyVersion: null, providerName: null, modelName: null },
    resumeExtraction, coverLetterExtraction: coverExtraction,
  })?.includes("모두 선택"), true);
  assert.equal(providerUnavailableBanner({
    available: false, policyVersion: null, providerName: null, modelName: null,
  }) !== null, true);
});

test("keeps pending request bodies and allows succeeded import while capability is unavailable", () => {
  const payload = {
    requestId: "b2345678-1234-1234-1234-123456789012",
    applicationRevision: 4,
    preparationRevision: 7,
    inputs: generationInputsFromSelection(resumeExtraction, coverExtraction),
    incompleteSourceAcknowledged: true,
    externalTransmissionConfirmed: true,
    policyVersion: "policy-v1",
    retryOf: null,
    possibleDuplicateCostAcknowledged: false,
  };
  const first = nextLetterGenerationCreateAttempt(null, payload);
  const retry = nextLetterGenerationCreateAttempt(first, { ...payload, requestId: "c2345678-1234-1234-1234-123456789012" });
  assert.equal(retry.requestId, first.requestId);
  assert.equal(retry.body, first.body);
  const changedInputs = nextLetterGenerationCreateAttempt(first, {
    ...payload,
    requestId: "c2345678-1234-1234-1234-123456789012",
    inputs: [
      { ...payload.inputs[0], extractionId: "e2345678-1234-1234-1234-123456789012", reviewRevision: 9 },
      payload.inputs[1],
    ],
  });
  assert.equal(changedInputs.body, first.body);
  assert.equal(JSON.parse(changedInputs.body).inputs[0].extractionId, resumeExtractionId);
  const importFirst = nextLetterGenerationImportAttempt(null, "d2345678-1234-1234-1234-123456789012");
  const importRetry = nextLetterGenerationImportAttempt(importFirst, "e2345678-1234-1234-1234-123456789012");
  assert.equal(importRetry.requestId, importFirst.requestId);
  assert.equal(canImportLetterGeneration("PREPARING", {
    status: "SUCCEEDED", candidate: { answers: [], warnings: [] }, importedLetterId: null,
  }, false), true);
  assert.equal(canImportLetterGeneration("SUBMITTED", {
    status: "SUCCEEDED", candidate: { answers: [], warnings: [] }, importedLetterId: null,
  }, false), false);
  assert.equal(canRetryLetterGeneration({ status: "OUTCOME_UNKNOWN" }), true);
  assert.equal(isConfirmedLetterGenerationCreateFailure(503, "LETTER_GENERATION_UNAVAILABLE"), true);
  assert.equal(shouldApplyLetterGenerationFetch({ generation: 2, currentGeneration: 2, aborted: false }), true);
  assert.equal(shouldApplyLetterGenerationFetch({ generation: 1, currentGeneration: 2, aborted: false }), false);
});

test("builds new create bodies from the current capability names and freezes them on retry", () => {
  const inputs = generationInputsFromSelection(resumeExtraction, coverExtraction);
  const payload = buildLetterGenerationCreateRequest({
    requestId: "b2345678-1234-1234-1234-123456789012",
    applicationRevision: 4,
    preparationRevision: 7,
    inputs,
    capability,
    retryOf: null,
    possibleDuplicateCostAcknowledged: false,
  });
  assert.deepEqual(currentGenerationConsentTarget(capability), {
    policyVersion: "policy-v1", expectedProviderName: "stub", expectedModelName: "stub-model",
  });
  assert.equal(payload.expectedProviderName, "stub");
  assert.equal(payload.expectedModelName, "stub-model");
  const first = nextLetterGenerationCreateAttempt(null, payload);
  const changedCapability = nextLetterGenerationCreateAttempt(first, buildLetterGenerationCreateRequest({
    requestId: "c2345678-1234-1234-1234-123456789012",
    applicationRevision: 4,
    preparationRevision: 7,
    inputs,
    capability: { ...capability, providerName: "other", modelName: "other-model", policyVersion: "policy-v2" },
    retryOf: null,
    possibleDuplicateCostAcknowledged: false,
  }));
  assert.equal(changedCapability.body, first.body);
  assert.equal(JSON.parse(changedCapability.body).expectedProviderName, "stub");
  assert.equal(JSON.parse(changedCapability.body).expectedModelName, "stub-model");
  assert.equal(JSON.parse(changedCapability.body).policyVersion, "policy-v1");
  const unavailableRetry = nextLetterGenerationCreateAttempt(first, buildLetterGenerationCreateRequest({
    requestId: "d2345678-1234-1234-1234-123456789012",
    applicationRevision: 4,
    preparationRevision: 7,
    inputs,
    capability: { available: false, policyVersion: null, providerName: null, modelName: null },
    retryOf: null,
    possibleDuplicateCostAcknowledged: false,
  }));
  assert.equal(unavailableRetry.body, first.body);
  assert.equal(buildLetterGenerationCreateRequest({
    requestId: "e2345678-1234-1234-1234-123456789012",
    applicationRevision: 4,
    preparationRevision: 7,
    inputs,
    capability: { available: false, policyVersion: null, providerName: null, modelName: null },
    retryOf: null,
    possibleDuplicateCostAcknowledged: false,
  }), null);
});

test("classifies generation policy change as a confirmed no-job rejection", () => {
  assert.equal(isLetterGenerationPolicyChanged(409, "GENERATION_POLICY_CHANGED"), true);
  assert.equal(isConfirmedLetterGenerationCreateFailure(409, "GENERATION_POLICY_CHANGED"), true);
  assert.equal(isLetterGenerationPolicyChanged(409, "REQUEST_CONFLICT"), false);
  assert.equal(isLetterGenerationPolicyChanged(400, "GENERATION_POLICY_CHANGED"), false);
  assert.equal(isConfirmedLetterGenerationCreateFailure(409, "UNKNOWN_CONFLICT"), false);
  assert.equal(generationBlockedReason({
    application, preparation, sources, capability: null, resumeExtraction, coverLetterExtraction: coverExtraction,
  })?.includes("생성 가능 여부"), true);
  assert.equal(canStartLetterGeneration({
    application, preparation, sources, capability: null, resumeExtraction, coverLetterExtraction: coverExtraction,
    unresolvedCreate: false,
  }), false);
  assert.equal(canStartLetterGeneration({
    application, preparation, sources, capability: null, resumeExtraction, coverLetterExtraction: coverExtraction,
    unresolvedCreate: true,
  }), true);
});
