import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildLetterGenerationCreateRequest, canImportLetterGeneration, canRetryLetterGeneration, canRetryLetterGenerationNow,
  canStartLetterGeneration, currentGenerationConsentTarget, generationBlockedReason, generationBudgetExhausted,
  generationBudgetExhaustedBanner, generationInputsFromSelection, isConfirmedLetterGenerationCreateFailure,
  isLetterGenerationPolicyChanged, isLetterGenerationPrivacyReviewRequired, nextLetterGenerationCreateAttempt,
  nextLetterGenerationImportAttempt, providerUnavailableBanner, reviewedExtractionsForVersion,
  retryDuplicateAckLabel, selectedGenerationSources, shouldApplyLetterGenerationFetch,
  storedReviewedTransmissionText,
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
const billingPolicy = {
  version: "openai-letter-v1", providerName: "OpenAI", modelName: "gpt-5.4-mini-2026-03-17", currency: "USD",
  monthlyLimitMicros: 5000000, perCallLimitMicros: 100000, inputRateMicrosPerMillion: 750000,
  outputRateMicrosPerMillion: 4500000, maxOutputTokens: 8000, store: false, trainingOptIn: false,
  dataPolicyUrl: "https://developers.openai.com/api/docs/guides/your-data",
  retentionNotice: "기본 비학습, 일부 로그 최대 30일, 예외 있음",
};
const openBudget = { periodStart: "2026-12-01", blocked: false, spentMicros: 0, reservedMicros: 0, remainingMicros: 5000000 };
const exhaustedBudget = { periodStart: "2026-12-01", blocked: false, spentMicros: 4900000, reservedMicros: 100000, remainingMicros: 0 };
const billedCapability = {
  available: true, policyVersion: "openai-letter-v1", providerName: "OpenAI",
  modelName: "gpt-5.4-mini-2026-03-17", policy: billingPolicy, budget: openBudget,
};
const exhaustedCapability = { ...billedCapability, budget: exhaustedBudget };
const missingKeyCapability = {
  available: false, policyVersion: null, providerName: null, modelName: null,
  policy: billingPolicy, budget: openBudget,
};
const transmissionPolicy = {
  version: "gemini-free-v1", providerName: "Google Gemini", modelName: "gemini-3.5-flash-lite",
  requiresReviewedText: true, maxChars: 60000, dataPolicyUrl: "https://ai.google.dev/gemini-api/terms",
  notice: "무료 서비스는 제품 개선과 사람 검토에 쓰일 수 있습니다.", freeTierOnly: true,
};
const geminiCapability = {
  available: true, policyVersion: "gemini-free-v1", providerName: "Google Gemini",
  modelName: "gemini-3.5-flash-lite", policy: null, budget: null, transmissionPolicy,
};
const geminiUnavailable = {
  available: false, policyVersion: null, providerName: null, modelName: null,
  policy: null, budget: null, transmissionPolicy,
};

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

test("blocks only new requests when budget is exhausted and keeps frozen replay plus import", () => {
  assert.equal(generationBlockedReason({
    application, preparation, sources, capability: billedCapability, resumeExtraction,
    coverLetterExtraction: coverExtraction,
  }), null);
  assert.equal(generationBudgetExhausted(exhaustedCapability), true);
  assert.equal(generationBlockedReason({
    application, preparation, sources, capability: exhaustedCapability, resumeExtraction,
    coverLetterExtraction: coverExtraction,
  })?.includes("예산이 남아 있지 않아"), true);
  assert.equal(canStartLetterGeneration({
    application, preparation, sources, capability: exhaustedCapability, resumeExtraction,
    coverLetterExtraction: coverExtraction, unresolvedCreate: false,
  }), false);
  assert.equal(canStartLetterGeneration({
    application, preparation, sources, capability: exhaustedCapability, resumeExtraction,
    coverLetterExtraction: coverExtraction, unresolvedCreate: true,
  }), true);
  assert.equal(canStartLetterGeneration({
    application, preparation, sources, capability: missingKeyCapability, resumeExtraction,
    coverLetterExtraction: coverExtraction, unresolvedCreate: true,
  }), true);
  assert.equal(canRetryLetterGenerationNow({
    capability: exhaustedCapability, capabilityRefreshRequired: false, unresolvedCreate: false,
  }), false);
  assert.equal(canRetryLetterGenerationNow({
    capability: exhaustedCapability, capabilityRefreshRequired: false, unresolvedCreate: true,
  }), true);
  assert.equal(canRetryLetterGenerationNow({
    capability: missingKeyCapability, capabilityRefreshRequired: false, unresolvedCreate: true,
  }), true);
  assert.equal(canImportLetterGeneration("PREPARING", {
    status: "SUCCEEDED", candidate: { answers: [], warnings: [] }, importedLetterId: null,
  }, false), true);
  assert.equal(providerUnavailableBanner(missingKeyCapability)?.includes("키가 없거나"), true);
  assert.equal(generationBudgetExhaustedBanner(exhaustedCapability)?.includes("새 요청"), true);
  assert.equal(generationBudgetExhaustedBanner(billedCapability), null);
  const frozen = nextLetterGenerationCreateAttempt(null, buildLetterGenerationCreateRequest({
    requestId: "b2345678-1234-1234-1234-123456789012",
    applicationRevision: 4,
    preparationRevision: 7,
    inputs: generationInputsFromSelection(resumeExtraction, coverExtraction),
    capability: billedCapability,
    retryOf: null,
    possibleDuplicateCostAcknowledged: false,
  }));
  const replay = nextLetterGenerationCreateAttempt(frozen, buildLetterGenerationCreateRequest({
    requestId: "c2345678-1234-1234-1234-123456789012",
    applicationRevision: 4,
    preparationRevision: 7,
    inputs: generationInputsFromSelection(resumeExtraction, coverExtraction),
    capability: exhaustedCapability,
    retryOf: null,
    possibleDuplicateCostAcknowledged: false,
  }));
  assert.equal(replay.body, frozen.body);
  assert.equal(JSON.parse(replay.body).policyVersion, "openai-letter-v1");
  assert.equal("budget" in JSON.parse(replay.body), false);
});

test("requires reviewed transmission only when capability asks for it and never auto-fills missing stored text", () => {
  const inputs = generationInputsFromSelection(resumeExtraction, coverExtraction);
  const legacy = buildLetterGenerationCreateRequest({
    requestId: "b2345678-1234-1234-1234-123456789012",
    applicationRevision: 4,
    preparationRevision: 7,
    inputs,
    capability,
    retryOf: null,
    possibleDuplicateCostAcknowledged: false,
  });
  assert.equal("reviewedTransmission" in legacy, false);
  assert.equal(buildLetterGenerationCreateRequest({
    requestId: "b2345678-1234-1234-1234-123456789012",
    applicationRevision: 4,
    preparationRevision: 7,
    inputs,
    capability: geminiCapability,
    retryOf: null,
    possibleDuplicateCostAcknowledged: false,
  }), null);
  const reviewed = buildLetterGenerationCreateRequest({
    requestId: "b2345678-1234-1234-1234-123456789012",
    applicationRevision: 4,
    preparationRevision: 7,
    inputs,
    capability: geminiCapability,
    retryOf: null,
    possibleDuplicateCostAcknowledged: false,
    reviewedTransmissionText: "직접 확인한 전송 글",
    privacyConfirmed: true,
  });
  assert.deepEqual(reviewed.reviewedTransmission, { text: "직접 확인한 전송 글", confirmed: true });
  const frozen = nextLetterGenerationCreateAttempt(null, reviewed);
  const replay = nextLetterGenerationCreateAttempt(frozen, buildLetterGenerationCreateRequest({
    requestId: "c2345678-1234-1234-1234-123456789012",
    applicationRevision: 4,
    preparationRevision: 7,
    inputs,
    capability: geminiCapability,
    retryOf: null,
    possibleDuplicateCostAcknowledged: false,
    reviewedTransmissionText: "다른 글",
    privacyConfirmed: true,
  }));
  assert.equal(replay.body, frozen.body);
  assert.equal(JSON.parse(replay.body).reviewedTransmission.text, "직접 확인한 전송 글");
  assert.equal(storedReviewedTransmissionText({ reviewedTransmissionText: "저장된 글" }), "저장된 글");
  assert.equal(storedReviewedTransmissionText({}), null);
  assert.equal(storedReviewedTransmissionText({ reviewedTransmissionText: null }), null);
  assert.equal(providerUnavailableBanner(geminiUnavailable)?.includes("무료 계정"), true);
  assert.equal(retryDuplicateAckLabel(geminiCapability).includes("유료로 자동 전환하지 않습니다"), true);
  assert.equal(isLetterGenerationPrivacyReviewRequired(400, "GENERATION_PRIVACY_REVIEW_REQUIRED"), true);
  assert.equal(isConfirmedLetterGenerationCreateFailure(400, "GENERATION_PRIVACY_REVIEW_REQUIRED"), true);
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
