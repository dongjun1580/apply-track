import { test } from "node:test";
import assert from "node:assert/strict";
import {
  answersMatchNormalized, isLetterAnswerView, isLetterSummary, isLetterSummaryPage, isLetterView,
  letterAnswersAreBlank, letterDownloadPath,
} from "../src/lib/letter-response.ts";

const applicationId = "12345678-1234-1234-1234-123456789012";
const otherApplicationId = "22345678-1234-1234-1234-123456789012";
const letterId = "32345678-1234-1234-1234-123456789012";
const questionId = "42345678-1234-1234-1234-123456789012";
const documentId = "52345678-1234-1234-1234-123456789012";
const versionId = "62345678-1234-1234-1234-123456789012";
const fileId = "72345678-1234-1234-1234-123456789012";

const file = {
  id: fileId,
  originalName: "resume.pdf",
  mediaType: "application/pdf",
  size: 2048,
  createdAt: "2026-12-21T01:00:00Z",
};
const input = {
  kind: "RESUME",
  documentId,
  documentVersionId: versionId,
  versionNo: 1,
  documentTitle: "기본 이력서",
  file,
};
const answer = {
  questionId,
  position: 1,
  prompt: "지원 동기를 작성해 주세요.",
  limitValue: 500,
  limitUnit: "CHARACTERS",
  spacePolicy: "INCLUDED",
  text: "",
};
const view = {
  id: letterId,
  applicationId,
  origin: "MANUAL",
  status: "DRAFT",
  revision: 0,
  preparationRevision: 3,
  posting: {
    companyName: "테스트회사",
    postingTitle: "백엔드",
    sourceUrl: null,
    jobDescription: "서버 개발",
    qualifications: null,
  },
  inputs: [input],
  answers: [answer],
  createdAt: "2026-12-21T02:00:00Z",
  updatedAt: "2026-12-21T02:00:00Z",
};
const summary = {
  id: letterId,
  applicationId,
  origin: "MANUAL",
  status: "DRAFT",
  revision: 0,
  preparationRevision: 3,
  questionCount: 1,
  inputCount: 1,
  createdAt: "2026-12-21T02:00:00Z",
  updatedAt: "2026-12-21T02:00:00Z",
};

test("accepts a blank manual draft, frozen inputs, and summaries without bodies", () => {
  assert.equal(isLetterView(view, applicationId, letterId), true);
  assert.equal(isLetterView({ ...view, inputs: [] }, applicationId, letterId), true);
  assert.equal(isLetterView({
    ...view,
    answers: [{ ...answer, position: 1 }],
  }, applicationId, letterId), true);
  assert.equal(letterAnswersAreBlank(view), true);
  assert.equal(isLetterSummary(summary, applicationId), true);
  assert.equal(isLetterSummaryPage({
    items: [summary], page: 0, size: 20, totalElements: 1, totalPages: 1,
  }, applicationId), true);
  assert.equal(letterDownloadPath(fileId), `/api/files/${fileId}`);
});

test("rejects generated claims, body-bearing summaries, capture files, and mismatched answers", () => {
  assert.equal(isLetterView({ ...view, origin: "AI" }, applicationId, letterId), false);
  assert.equal(isLetterView({ ...view, status: "FINAL" }, applicationId, letterId), false);
  assert.equal(isLetterView({ ...view, applicationId: otherApplicationId }, applicationId, letterId), false);
  assert.equal(isLetterView({ ...view, id: otherApplicationId }, applicationId, letterId), false);
  assert.equal(isLetterAnswerView({ ...answer, text: "첫줄\r\n둘째줄" }), false);
  assert.equal(isLetterAnswerView({ ...answer, text: "숨은\u0000문자" }), false);
  assert.equal(isLetterAnswerView({ ...answer, text: "숨은\u007f문자" }), false);
  assert.equal(isLetterAnswerView({ ...answer, text: "숨은\u0085문자" }), false);
  assert.equal(isLetterAnswerView({ ...answer, text: "숨은\u009f문자" }), false);
  assert.equal(isLetterView({
    ...view,
    inputs: [{ ...input, file: { ...file, mediaType: "image/png", originalName: "q.png" } }],
  }, applicationId, letterId), false);
  assert.equal(isLetterSummary({ ...summary, answers: [answer] }, applicationId), false);
  assert.equal(isLetterSummary({ ...summary, posting: view.posting }, applicationId), false);
  assert.equal(answersMatchNormalized(view, [{ questionId, text: "다른 답" }]), false);
  assert.equal(letterDownloadPath("https://evil.example/file"), null);
});

test("accepts a large Korean answer within the 20000 character bound", () => {
  const text = "가".repeat(20000);
  const filled = { ...view, answers: [{ ...answer, text }] };
  assert.equal(isLetterView(filled, applicationId, letterId), true);
  assert.equal(isLetterAnswerView({ ...answer, text: "가".repeat(20001) }), false);
});
