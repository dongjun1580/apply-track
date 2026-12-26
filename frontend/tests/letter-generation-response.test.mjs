import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isLetterGenerationCapability, isLetterGenerationSummary, isLetterGenerationSummaryPage, isLetterGenerationView,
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

test("accepts canonical queued and succeeded jobs, summaries, and unknown failure codes", () => {
  assert.equal(isLetterGenerationView(queued, { applicationId, jobId }), true);
  assert.equal(isLetterGenerationView(succeeded, { applicationId, jobId }), true);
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
