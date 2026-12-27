import { test } from "node:test";
import assert from "node:assert/strict";
import {
  formatUsdFromMicros, generationRequiresReviewedText, isLetterGenerationCapability, isLetterGenerationSummary,
  isLetterGenerationSummaryPage, isLetterGenerationView, isUtcMonthStart, letterGenerationBudgetPeriodLabel,
  letterGenerationFailureLabel, remainingBudgetMicros,
} from "../src/lib/letter-generation-response.ts";

const applicationId = "12345678-1234-1234-1234-123456789012";
const jobId = "22345678-1234-1234-1234-123456789012";
const questionId = "32345678-1234-1234-1234-123456789012";
const resumeDocumentId = "42345678-1234-1234-1234-123456789012";
const coverDocumentId = "52345678-1234-1234-1234-123456789012";
const resumeVersionId = "62345678-1234-1234-1234-123456789012";
const coverVersionId = "72345678-1234-1234-1234-123456789012";
const resumeFileId = "82345678-1234-1234-1234-123456789012";
const coverFileId = "92345678-1234-1234-1234-123456789012";
const resumeExtractionId = "a2345678-1234-1234-1234-123456789012";
const coverExtractionId = "b2345678-1234-1234-1234-123456789012";

const file = (id, name) => ({
  id, originalName: name, mediaType: "application/pdf", size: 2048, createdAt: "2026-12-21T01:00:00Z",
});
const posting = {
  companyName: "테스트회사", postingTitle: "백엔드", sourceUrl: null, jobDescription: "서버 개발", qualifications: null,
};
const inputs = [
  {
    kind: "RESUME", documentId: resumeDocumentId, documentVersionId: resumeVersionId, versionNo: 1,
    documentTitle: "기본 이력서", file: file(resumeFileId, "resume.pdf"),
    extractionId: resumeExtractionId, reviewRevision: 1,
  },
  {
    kind: "COVER_LETTER", documentId: coverDocumentId, documentVersionId: coverVersionId, versionNo: 2,
    documentTitle: "기본 자기소개서", file: file(coverFileId, "cover.pdf"),
    extractionId: coverExtractionId, reviewRevision: 1,
  },
];
const questions = [{
  questionId, position: 1, prompt: "지원 동기를 작성해 주세요.", limitValue: 500, limitUnit: "CHARACTERS",
  spacePolicy: "INCLUDED",
}];
const summary = {
  id: jobId,
  applicationId,
  status: "QUEUED",
  applicationRevision: 4,
  preparationRevision: 7,
  policyVersion: "policy-v1",
  providerName: "stub",
  modelName: "stub-model",
  retryOf: null,
  importedLetterId: null,
  failureCode: null,
  createdAt: "2026-12-22T01:00:00Z",
  startedAt: null,
  completedAt: null,
};
const queued = {
  ...summary,
  posting,
  inputs,
  questions,
  candidate: null,
};
const succeeded = {
  ...queued,
  status: "SUCCEEDED",
  startedAt: "2026-12-22T01:00:01Z",
  completedAt: "2026-12-22T01:00:08Z",
  candidate: {
    answers: [{ questionId, text: "지원 동기 초안", usedSourceKinds: ["RESUME", "POSTING", "QUESTION"] }],
    warnings: ["사실 여부는 사용자가 확인해야 합니다."],
  },
};
const unknown = {
  ...queued,
  status: "OUTCOME_UNKNOWN",
  startedAt: "2026-12-22T01:00:01Z",
  completedAt: "2026-12-22T01:00:08Z",
  failureCode: null,
  candidate: null,
};

const policy = {
  version: "openai-letter-v1",
  providerName: "OpenAI",
  modelName: "gpt-5.4-mini-2026-03-17",
  currency: "USD",
  monthlyLimitMicros: 5000000,
  perCallLimitMicros: 100000,
  inputRateMicrosPerMillion: 750000,
  outputRateMicrosPerMillion: 4500000,
  maxOutputTokens: 8000,
  store: false,
  trainingOptIn: false,
  dataPolicyUrl: "https://developers.openai.com/api/docs/guides/your-data",
  retentionNotice: "기본 비학습, 일부 로그 최대 30일, 예외 있음",
};
const budget = {
  periodStart: "2026-12-01", blocked: false,
  spentMicros: 200000,
  reservedMicros: 100000,
  remainingMicros: 4700000,
};
const availablePolicyCapability = {
  available: true,
  policyVersion: "openai-letter-v1",
  providerName: "OpenAI",
  modelName: "gpt-5.4-mini-2026-03-17",
  policy,
  budget,
};
const unavailablePolicyCapability = {
  available: false,
  policyVersion: null,
  providerName: null,
  modelName: null,
  policy,
  budget,
};
const transmissionPolicy = {
  version: "gemini-free-v1",
  providerName: "Google Gemini",
  modelName: "gemini-3.5-flash-lite",
  requiresReviewedText: true,
  maxChars: 60000,
  dataPolicyUrl: "https://ai.google.dev/gemini-api/terms",
  notice: "무료 서비스는 제품 개선과 사람 검토에 쓰일 수 있습니다.",
  freeTierOnly: true,
};
const availableTransmissionCapability = {
  available: true,
  policyVersion: "gemini-free-v1",
  providerName: "Google Gemini",
  modelName: "gemini-3.5-flash-lite",
  policy: null,
  budget: null,
  transmissionPolicy,
};
const unavailableTransmissionCapability = {
  available: false,
  policyVersion: null,
  providerName: null,
  modelName: null,
  policy: null,
  budget: null,
  transmissionPolicy,
};

test("accepts unavailable capability with nullable names and available capability with required names", () => {
  assert.equal(isLetterGenerationCapability({
    available: false, policyVersion: null, providerName: null, modelName: null,
  }), true);
  assert.equal(isLetterGenerationCapability({
    available: true, policyVersion: "policy-v1", providerName: "stub", modelName: "stub-model",
  }), true);
  assert.equal(isLetterGenerationCapability({
    available: true, policyVersion: null, providerName: "stub", modelName: "stub-model",
  }), false);
  assert.equal(isLetterGenerationCapability({
    available: false, policyVersion: null, providerName: null, modelName: null, extra: true,
  }), false);
});

test("accepts six-field capability with paired nullable policy and budget", () => {
  assert.equal(isLetterGenerationCapability({
    available: false, policyVersion: null, providerName: null, modelName: null, policy: null, budget: null,
  }), true);
  assert.equal(isLetterGenerationCapability({
    available: true, policyVersion: "policy-v1", providerName: "stub", modelName: "stub-model",
    policy: null, budget: null,
  }), true);
  assert.equal(isLetterGenerationCapability(availablePolicyCapability), true);
  assert.equal(isLetterGenerationCapability(unavailablePolicyCapability), true);
  assert.equal(isLetterGenerationCapability({
    ...availablePolicyCapability,
    budget: { ...budget, spentMicros: 4900000, reservedMicros: 200000, remainingMicros: 0 },
  }), true);
});

test("accepts seven-field capability with nullable transmission policy and keeps legacy four and six fields", () => {
  assert.equal(isLetterGenerationCapability({
    available: false, policyVersion: null, providerName: null, modelName: null,
  }), true);
  assert.equal(isLetterGenerationCapability(availablePolicyCapability), true);
  assert.equal(isLetterGenerationCapability(availableTransmissionCapability), true);
  assert.equal(isLetterGenerationCapability(unavailableTransmissionCapability), true);
  assert.equal(isLetterGenerationCapability({
    ...availablePolicyCapability, transmissionPolicy: null,
  }), true);
  assert.equal(generationRequiresReviewedText(availableTransmissionCapability), true);
  assert.equal(generationRequiresReviewedText(availablePolicyCapability), false);
  assert.equal(generationRequiresReviewedText({
    available: true, policyVersion: "policy-v1", providerName: "stub", modelName: "stub-model",
  }), false);
});

test("rejects incomplete or inconsistent transmission policy capability shapes", () => {
  assert.equal(isLetterGenerationCapability({
    available: true, policyVersion: "gemini-free-v1", providerName: "Google Gemini",
    modelName: "gemini-3.5-flash-lite", transmissionPolicy,
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...availableTransmissionCapability, transmissionPolicy: { ...transmissionPolicy, extra: true },
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...availableTransmissionCapability, transmissionPolicy: { ...transmissionPolicy, maxChars: 60001 },
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...availableTransmissionCapability, transmissionPolicy: { ...transmissionPolicy, dataPolicyUrl: "http://ai.google.dev/gemini-api/terms" },
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...availableTransmissionCapability, providerName: "Other",
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...availableTransmissionCapability, transmissionPolicy: { ...transmissionPolicy, requiresReviewedText: "yes" },
  }), false);
});

test("rejects malformed policy, budget, dates, remaining, and name consistency", () => {
  assert.equal(isLetterGenerationCapability({
    available: true, policyVersion: "openai-letter-v1", providerName: "OpenAI",
    modelName: "gpt-5.4-mini-2026-03-17", policy,
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...availablePolicyCapability, budget: null,
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...availablePolicyCapability, policy: { ...policy, extra: true },
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...availablePolicyCapability, policy: { ...policy, currency: "KRW" },
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...availablePolicyCapability, policy: { ...policy, monthlyLimitMicros: -1 },
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...availablePolicyCapability, policy: { ...policy, perCallLimitMicros: 1.5 },
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...availablePolicyCapability, policy: { ...policy, monthlyLimitMicros: Number.MAX_SAFE_INTEGER + 1 },
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...availablePolicyCapability, policy: { ...policy, store: 0 },
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...availablePolicyCapability, policy: { ...policy, dataPolicyUrl: "http://developers.openai.com/api/docs/guides/your-data" },
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...availablePolicyCapability, budget: { ...budget, periodStart: "2026-12-02" },
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...availablePolicyCapability, budget: { ...budget, periodStart: "2026-12-01T00:00:00Z" },
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...availablePolicyCapability, budget: { ...budget, remainingMicros: 4700001 },
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...availablePolicyCapability, policyVersion: "other-policy",
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...availablePolicyCapability, providerName: "Other",
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...unavailablePolicyCapability, policyVersion: "openai-letter-v1",
  }), false);
  assert.equal(isLetterGenerationCapability({
    ...unavailablePolicyCapability, providerName: "OpenAI",
  }), false);
  assert.equal(isUtcMonthStart("2026-12-01"), true);
  assert.equal(isUtcMonthStart("2026-12-15"), false);
  assert.equal(remainingBudgetMicros(5000000, 200000, 100000), 4700000);
  assert.equal(remainingBudgetMicros(5000000, 4900000, 200000), 0);
});

test("formats microUSD amounts, UTC month labels, and budget exceeded failures", () => {
  assert.equal(formatUsdFromMicros(5000000), "$5");
  assert.equal(formatUsdFromMicros(100000), "$0.10");
  assert.equal(formatUsdFromMicros(4700000), "$4.70");
  assert.equal(formatUsdFromMicros(0), "$0");
  assert.equal(formatUsdFromMicros(-1), null);
  assert.equal(letterGenerationBudgetPeriodLabel("2026-12-01"), "2026-12-01부터의 UTC 월");
  assert.equal(letterGenerationFailureLabel("BUDGET_EXCEEDED"), "앱이 계산한 월 예산을 넘어 생성을 중단했습니다.");
  assert.equal(letterGenerationFailureLabel("QUOTA_EXCEEDED"), "무료 사용 한도를 넘어 생성을 중단했습니다. 유료로 자동 전환하지 않습니다.");
  assert.equal(isLetterGenerationView({
    ...queued,
    status: "FAILED",
    startedAt: "2026-12-22T01:00:01Z",
    completedAt: "2026-12-22T01:00:08Z",
    failureCode: "BUDGET_EXCEEDED",
  }, { applicationId, jobId }), true);
  assert.equal(isLetterGenerationView({
    ...unknown, failureCode: "BUDGET_EXCEEDED",
  }, { applicationId, jobId }), false);
});

test("accepts canonical queued and succeeded jobs, summaries, and unknown failure codes", () => {
  assert.equal(isLetterGenerationView(queued, { applicationId, jobId }), true);
  assert.equal(isLetterGenerationView({ ...queued, reviewedTransmissionText: null }, { applicationId, jobId }), true);
  assert.equal(isLetterGenerationView({ ...queued, reviewedTransmissionText: "검토한 전송 글" }, { applicationId, jobId }), true);
  assert.equal(isLetterGenerationView({ ...queued, reviewedTransmissionText: "a".repeat(60001) }, { applicationId, jobId }), false);
  assert.equal(isLetterGenerationView({ ...queued, reviewedTransmissionText: "검토\u0000글" }, { applicationId, jobId }), false);
  assert.equal(isLetterGenerationSummary({ ...summary, reviewedTransmissionText: "검토한 전송 글" }, { applicationId, jobId }), false);
  assert.equal(isLetterGenerationView(succeeded, { applicationId, jobId }), true);
  assert.equal(isLetterGenerationView({
    ...queued,
    status: "FAILED",
    startedAt: "2026-12-22T01:00:01Z",
    completedAt: "2026-12-22T01:00:08Z",
    failureCode: "QUOTA_EXCEEDED",
  }, { applicationId, jobId }), true);
  assert.equal(isLetterGenerationView(unknown, { applicationId, jobId }), true);
  assert.equal(isLetterGenerationView({ ...unknown, failureCode: "TIMEOUT" }, { applicationId, jobId }), true);
  assert.equal(isLetterGenerationView({ ...unknown, failureCode: "WORKER_INTERRUPTED" }, { applicationId, jobId }), true);
  assert.equal(isLetterGenerationSummary(summary, { applicationId, jobId }), true);
  assert.equal(isLetterGenerationSummaryPage({
    items: [summary], page: 0, size: 20, totalElements: 1, totalPages: 1,
  }, applicationId, { page: 0, size: 20 }), true);
});

test("rejects outdated aliases, list bodies, QUESTIONS, and invalid unknown outcomes", () => {
  assert.equal(isLetterGenerationView({
    ...succeeded,
    questions: [{
      questionId, position: 1, text: "지원 동기를 작성해 주세요.", limitType: "CHARACTERS",
      limitValue: 500, spacesIncluded: "INCLUDED",
    }],
  }, { applicationId, jobId }), false);
  assert.equal(isLetterGenerationView({
    ...queued,
    inputs: inputs.map(input => Object.fromEntries(Object.entries(input).filter(([key]) => key !== "documentTitle"))),
  }, { applicationId, jobId }), false);
  assert.equal(isLetterGenerationView({
    ...succeeded,
    candidate: { answers: [{ questionId, text: "초안", usedSourceKinds: ["QUESTIONS"] }], warnings: [] },
  }, { applicationId, jobId }), false);
  assert.equal(isLetterGenerationView({ ...queued, candidate: succeeded.candidate }, { applicationId, jobId }), false);
  assert.equal(isLetterGenerationView({ ...succeeded, candidate: null }, { applicationId, jobId }), false);
  assert.equal(isLetterGenerationView({ ...unknown, candidate: succeeded.candidate }, { applicationId, jobId }), false);
  assert.equal(isLetterGenerationView({ ...unknown, failureCode: "PROVIDER_ERROR" }, { applicationId, jobId }), false);
  assert.equal(isLetterGenerationView({ ...queued, inputs: [inputs[0]] }, { applicationId, jobId }), false);
  assert.equal(isLetterGenerationView({
    ...succeeded,
    candidate: { answers: [{ questionId, text: "초안", usedSourceKinds: ["CAPTURE"] }], warnings: [] },
  }, { applicationId, jobId }), false);
  assert.equal(isLetterGenerationView({ ...queued, extra: true }, { applicationId, jobId }), false);
  assert.equal(isLetterGenerationSummary(queued, { applicationId, jobId }), false);
  assert.equal(isLetterGenerationSummaryPage({
    items: [queued], page: 0, size: 20, totalElements: 1, totalPages: 1,
  }, applicationId, { page: 0, size: 20 }), false);
  assert.equal(isLetterGenerationSummaryPage({
    items: [summary], page: 1, size: 20, totalElements: 1, totalPages: 1,
  }, applicationId, { page: 0, size: 20 }), false);
});

 test('blocked budget has zero remaining before monthly limit', () => {
  assert.equal(isLetterGenerationCapability({ ...availablePolicyCapability, budget: { ...budget, blocked: true, remainingMicros: 0 } }), true);
  assert.equal(isLetterGenerationCapability({ ...availablePolicyCapability, budget: { ...budget, blocked: true } }), false);
});
